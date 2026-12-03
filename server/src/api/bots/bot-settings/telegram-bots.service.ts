import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectBot } from 'nestjs-telegraf';
import { Telegraf } from 'telegraf';
import { Repository } from 'typeorm';
import config from 'src/config';
import { TelegramBotSettingEntity } from 'src/core/entity/telegram-bot-setting.entity';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { ActivityLogService } from 'src/api/activity-log/activity-log.service';
import {
  addToGroupUrl,
  botIdOfToken,
  botUrl,
  BotErrorKind,
  classifyBotError,
  clipText,
  fetchTelegramBotInfo,
  isTelegramBotKind,
  isUsableBotToken,
  isValidBotTokenFormat,
  redactBotToken,
  TELEGRAM_BOT_KINDS,
  TELEGRAM_BOT_LABELS,
  TelegramBotInfo,
  TelegramBotKind,
  tokenLast4,
} from './telegram-bot.util';

/**
 * Bot ish holati:
 *  - running      — polling ishlayapti (getMe o'tdi);
 *  - starting     — getMe / deleteWebhook kutilmoqda;
 *  - stopping     — to'xtatilmoqda (ishlayotgan handlerlar tugashi kutilmoqda);
 *  - stopped      — to'xtatilgan («Qayta ishga tushirish» yoqadi);
 *  - disabled     — superadmin o'chirgan;
 *  - no_token     — token yo'q (na bazada, na env'da);
 *  - error        — ishga tushmadi yoki yiqildi (`error_kind`);
 *  - env_disabled — serverda `BOTS_ENABLED=false` (lokal): polling ham,
 *                   chiquvchi xabar ham yo'q, platformadan yoqib bo'lmaydi.
 */
export type TelegramBotStatus =
  | 'running'
  | 'starting'
  | 'stopping'
  | 'stopped'
  | 'disabled'
  | 'no_token'
  | 'error'
  | 'env_disabled';

export type TelegramBotTokenSource = 'db' | 'env' | 'none';

interface EffectiveBotConfig {
  token: string | null;
  source: TelegramBotTokenSource;
  enabled: boolean;
}

interface BotCheckResult {
  ok: boolean;
  at: number;
  error_kind: BotErrorKind | null;
  error: string | null;
}

interface BotRuntimeState {
  status: TelegramBotStatus;
  username: string | null;
  bot_id: number | null;
  first_name: string | null;
  started_at: number | null;
  error_kind: BotErrorKind | null;
  error_status: number | null;
  last_error: string | null;
  error_at: number | null;
  last_check: BotCheckResult | null;
}

interface BotSlot {
  kind: TelegramBotKind;
  bot: Telegraf<any>;
  /** Joriy `bot.launch()` — polling to'xtaganda settle bo'ladi (hech qachon reject emas). */
  launch: Promise<void> | null;
  stopRequested: boolean;
  /** To'xtash vaqt chegarasiga sig'madi — u tugagach avtomatik ishga tushadi. */
  startAfterStop: boolean;
  retryTimer: NodeJS.Timeout | null;
  retryAt: number | null;
  retryAttempt: number;
  /** Shu bot ustidagi amallar ketma-ket bajariladi (ikki tugma bosilsa ham). */
  queue: Promise<unknown>;
  state: BotRuntimeState;
}

export interface TelegramBotPublicView {
  kind: TelegramBotKind;
  label: string;
  is_enabled: boolean;
  /** Token bormi (qiymati HECH QACHON qaytmaydi). */
  token_set: boolean;
  token_source: TelegramBotTokenSource;
  token_last4: string | null;
  /** Serverda (`.env`) zaxira token bormi. */
  env_token_set: boolean;
  /** Serverdagi `BOTS_ENABLED` (false — lokal, botlar umuman ishlamaydi). */
  bots_enabled_env: boolean;
  status: TelegramBotStatus;
  username: string | null;
  bot_id: number | null;
  first_name: string | null;
  started_at: number | null;
  error_kind: BotErrorKind | null;
  error_status: number | null;
  last_error: string | null;
  error_at: number | null;
  last_check: BotCheckResult | null;
  retry_at: number | null;
  bot_url: string | null;
  add_to_group_url: string | null;
  web_app_url: string | null;
  updated_at: number | null;
}

export interface UpdateTelegramBotInput {
  token?: string;
  is_enabled?: boolean;
}

/** getMe + deleteWebhook kutiladigan vaqt (keyin javob «starting» bilan qaytadi). */
const START_WAIT_MS = 12_000;
/** Polling to'xtashini kutish (AI handler 90 s gacha ishlashi mumkin — keyin fon rejimida). */
const STOP_WAIT_MS = 10_000;
/** Vaqtinchalik xatoda qayta urinish oraliqlari. */
const RETRY_DELAYS_MS = [15_000, 30_000, 60_000, 120_000, 300_000];
/** getMe bosqichida to'xtatish so'ralganini bildiruvchi ichki xato. */
const STOPPED_BEFORE_POLLING = 'beepost: stop requested before polling';
const GATE_FLAG = '__beepostOutboundGate__';

const delay = (ms: number) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    t.unref?.();
  });

/**
 * TELEGRAM BOTLARNI PLATFORMADAN BOSHQARISH.
 *
 * Ikki bot (`notify` — guruh xabarnoma boti, `order` — buyurtma boti)
 * nestjs-telegraf moduli sifatida server ishga tushganda yaratiladi va
 * handlerlari (`@Update`) shu nusxaga bog'lanadi. Shuning uchun bot
 * nusxasini almashtirmaymiz — uni JOYIDA boshqaramiz:
 *   · `launchOptions: false` (modullarda) — nestjs-telegraf o'zi ishga
 *     tushirmaydi, bu servis `onApplicationBootstrap` da ishga tushiradi;
 *   · token almashtirish: polling to'xtatiladi → `bot.telegram.token`
 *     yangilanadi → `botInfo` tozalanadi → `bot.launch()` (getMe yangi
 *     token bilan, `dropPendingUpdates`).
 *
 * TOKEN MANBAI: bazadagi token (`telegram_bot_settings`) → bo'lmasa env.
 * Bazada token bo'lsa env tokeni UMUMAN ishlatilmaydi — ayniqsa Telegram
 * WebApp kirishini tekshirishda (`getWebAppVerificationTokens`): sizib
 * chiqqan eski token bilan soxta `initData` yasab bo'lmasin.
 *
 * `BOTS_ENABLED=false` (lokal) hurmat qilinadi: polling hech qachon
 * boshlanmaydi, chiquvchi xabarlar `muteBotOutbound` bilan yopiq qoladi.
 * Faqat token tekshiruvi (getMe) ishlaydi — u xabar olmaydi va yubormaydi.
 */
@Injectable()
export class TelegramBotsService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger('TelegramBots');
  private readonly rows = new Map<TelegramBotKind, TelegramBotSettingEntity>();
  private readonly slots: Record<TelegramBotKind, BotSlot>;
  private settingsLoaded = false;

  constructor(
    @InjectRepository(TelegramBotSettingEntity)
    private readonly repo: Repository<TelegramBotSettingEntity>,
    private readonly activityLog: ActivityLogService,
    @InjectBot(config.BOT_NAME) notifyBot: Telegraf<any>,
    @InjectBot(config.ORDER_BOT_NAME) orderBot: Telegraf<any>,
  ) {
    this.slots = {
      notify: this.newSlot('notify', notifyBot),
      order: this.newSlot('order', orderBot),
    };
  }

  // ───────────────────────── hayot sikli ─────────────────────────

  /**
   * Sozlamalar HTTP so'rovlardan OLDIN yuklanadi (Nest `onModuleInit` ni
   * kutadi): WebApp kirishi birinchi so'rovdanoq amaldagi token bilan
   * tekshiriladi.
   */
  async onModuleInit(): Promise<void> {
    await this.loadSettings();
    for (const kind of TELEGRAM_BOT_KINDS) {
      this.installOutboundGate(kind);
      const eff = this.effective(kind);
      // Chiquvchi xabarlar ham (`bot.telegram.sendMessage`) birinchi
      // daqiqadan amaldagi token bilan ketsin.
      if (eff.token) this.applyToken(this.slots[kind], eff.token);
    }
  }

  /** Botlar fon rejimida ishga tushadi — sekin getMe HTTP ko'tarilishini to'smaydi. */
  onApplicationBootstrap(): void {
    for (const kind of TELEGRAM_BOT_KINDS) {
      void this.enqueue(kind, () => this.startNow(kind));
    }
  }

  // ───────────────────────── ommaviy API ─────────────────────────

  /**
   * Telegram WebApp `initData` imzosini tekshirish uchun AMALDAGI tokenlar
   * (buyurtma boti birinchi). Bazada token bo'lsa — faqat u; env tokeni
   * qo'shilmaydi.
   */
  getWebAppVerificationTokens(): string[] {
    return (['order', 'notify'] as const)
      .map((kind) => this.effective(kind).token)
      .filter((token): token is string => Boolean(token));
  }

  async list(): Promise<TelegramBotPublicView[]> {
    if (!this.settingsLoaded) await this.loadSettings();
    return TELEGRAM_BOT_KINDS.map((kind) => this.toPublic(kind));
  }

  async get(kind: string): Promise<TelegramBotPublicView> {
    const k = this.assertKind(kind);
    if (!this.settingsLoaded) await this.loadSettings();
    return this.toPublic(k);
  }

  /**
   * Tokenni almashtirish va/yoki yoqish-o'chirish.
   *
   * Bo'sh (yoki yuborilmagan) token — eski token SAQLANADI. Yangi token
   * saqlashdan OLDIN getMe bilan tekshiriladi: xato token yozilib bot
   * o'chib qolmasin.
   */
  async update(
    kind: string,
    input: UpdateTelegramBotInput,
    user?: JwtPayload | null,
  ): Promise<TelegramBotPublicView & { bot_changed: boolean }> {
    const k = this.assertKind(kind);
    if (!this.settingsLoaded) await this.loadSettings();

    const rawToken =
      typeof input?.token === 'string' ? input.token.trim() : '';
    const tokenGiven = rawToken.length > 0;
    const enabledGiven = typeof input?.is_enabled === 'boolean';
    if (!tokenGiven && !enabledGiven) {
      return { ...this.toPublic(k), bot_changed: false };
    }

    let newInfo: TelegramBotInfo | null = null;
    if (tokenGiven) {
      newInfo = await this.validateNewToken(k, rawToken);
    }

    return this.enqueue(k, async () => {
      const before = this.effective(k);
      const beforeState = this.slots[k].state;
      const row =
        this.rows.get(k) ??
        this.repo.create({ kind: k, token: null, is_enabled: true });

      const tokenChanged = tokenGiven && rawToken !== before.token;
      const enabledChanged =
        enabledGiven && input.is_enabled !== before.enabled;
      if (!tokenChanged && !enabledChanged) {
        return { ...this.toPublic(k), bot_changed: false };
      }

      const nextRow = this.repo.create({
        ...row,
        token: tokenChanged ? rawToken : row.token,
        is_enabled: enabledGiven ? Boolean(input.is_enabled) : row.is_enabled,
      });
      const saved = await this.repo.save(nextRow);

      // Avval eski sozlama bilan to'xtatamiz (gate ham eski holatda) —
      // keyin keshni yangilab, yangi token bilan ishga tushiramiz.
      const slot = this.slots[k];
      const stopped = await this.stopNow(k);
      this.rows.set(k, saved);
      const after = this.effective(k);
      if (stopped && after.token) this.applyToken(slot, after.token);
      if (tokenChanged && newInfo) {
        slot.state = {
          ...slot.state,
          username: newInfo.username,
          bot_id: newInfo.id,
          first_name: newInfo.first_name,
        };
      }
      await this.startNow(k);

      const oldBotId = botIdOfToken(before.token);
      const newBotId = botIdOfToken(after.token);
      const botChanged = Boolean(
        tokenChanged && oldBotId && newBotId && oldBotId !== newBotId,
      );

      const parts: string[] = [];
      if (tokenChanged) {
        parts.push(
          `token almashtirildi (…${tokenLast4(after.token) ?? '????'}${
            newInfo?.username ? `, @${newInfo.username}` : ''
          })`,
        );
        if (botChanged) parts.push('BOSHQA botga o‘tildi');
      }
      if (enabledChanged) {
        parts.push(after.enabled ? 'yoqildi' : 'o‘chirildi');
      }

      await this.activityLog.log({
        entity_type: 'telegram_bot',
        entity_id: saved.id,
        action: 'telegram_bot_updated',
        old_value: {
          kind: k,
          is_enabled: before.enabled,
          token_source: before.source,
          token_last4: tokenLast4(before.token),
          bot_username: beforeState.username,
        },
        new_value: {
          kind: k,
          is_enabled: after.enabled,
          token_source: after.source,
          token_last4: tokenLast4(after.token),
          bot_username: newInfo?.username ?? this.slots[k].state.username,
          bot_changed: botChanged,
          // Konvensiya (LDG/Elchi): maxfiy maydon QIYMATI emas, NOMI.
          ...(tokenChanged ? { masked_fields: ['token'] } : {}),
        },
        description: `${TELEGRAM_BOT_LABELS[k]}: ${parts.join(', ')}`,
        user: user ?? null,
      });

      return { ...this.toPublic(k), bot_changed: botChanged };
    });
  }

  /** «Qayta ishga tushirish» — amaldagi sozlama bilan to'xtatib, qayta yoqadi. */
  async restart(
    kind: string,
    user?: JwtPayload | null,
  ): Promise<TelegramBotPublicView> {
    const k = this.assertKind(kind);
    if (!this.settingsLoaded) await this.loadSettings();
    return this.enqueue(k, async () => {
      const before = this.slots[k].state.status;
      // activity_log.entity_id — uuid: qator bo'lmasa (env tokeni) sukut
      // qiymatlar bilan yaratiladi (token null → env, yoqilgan — o'zgarishsiz).
      const row = await this.ensureRow(k);
      await this.stopNow(k);
      await this.startNow(k);
      const view = this.toPublic(k);
      await this.activityLog.log({
        entity_type: 'telegram_bot',
        entity_id: row.id,
        action: 'telegram_bot_restarted',
        old_value: { kind: k, status: before },
        new_value: {
          kind: k,
          status: view.status,
          bot_username: view.username,
          ...(view.error_kind ? { error_kind: view.error_kind } : {}),
        },
        description: `${TELEGRAM_BOT_LABELS[k]} qayta ishga tushirildi (holat: ${view.status})`,
        user: user ?? null,
      });
      return view;
    });
  }

  /**
   * «Holatni tekshirish» — amaldagi token bilan YANGI getMe (polling'ga
   * tegmaydi). Natija `last_check` da; bot nomi/username yangilanadi.
   */
  async check(kind: string): Promise<TelegramBotPublicView> {
    const k = this.assertKind(kind);
    if (!this.settingsLoaded) await this.loadSettings();
    const slot = this.slots[k];
    const eff = this.effective(k);
    if (!eff.token) {
      slot.state = { ...slot.state, last_check: null };
      return this.toPublic(k);
    }
    try {
      const info = await this.probeToken(eff.token);
      slot.state = {
        ...slot.state,
        username: info.username,
        bot_id: info.id,
        first_name: info.first_name,
        last_check: { ok: true, at: Date.now(), error_kind: null, error: null },
      };
    } catch (error) {
      const { kind: errorKind } = classifyBotError(error);
      slot.state = {
        ...slot.state,
        last_check: {
          ok: false,
          at: Date.now(),
          error_kind: errorKind,
          error: this.safeErrorText(error),
        },
      };
    }
    return this.toPublic(k);
  }

  // ───────────────────────── ichki: sozlamalar ─────────────────────────

  /** Test va env o'qish uchun bitta joy. */
  protected env(): {
    botsEnabled: boolean;
    tokens: Record<TelegramBotKind, string>;
    webAppUrl: string;
  } {
    return {
      botsEnabled: config.BOTS_ENABLED,
      tokens: { notify: config.BOT_TOKEN, order: config.ORDER_BOT_TOKEN },
      webAppUrl: config.WEB_APP_URL,
    };
  }

  /** Tashqi so'rov (getMe) — testda almashtiriladi. */
  protected probeToken(token: string): Promise<TelegramBotInfo> {
    return fetchTelegramBotInfo(token);
  }

  private async loadSettings(): Promise<void> {
    try {
      const rows = await this.repo.find();
      this.rows.clear();
      for (const row of rows) {
        if (isTelegramBotKind(row.kind)) this.rows.set(row.kind, row);
      }
      this.settingsLoaded = true;
    } catch (error) {
      // Jadval yo'q (migratsiya yurmagan) yoki baza vaqtincha ishlamayapti —
      // env tokenlari bilan davom etamiz, keyingi so'rovda qayta urinamiz.
      this.logger.error(
        `telegram_bot_settings o'qilmadi — env tokenlari ishlatiladi: ${this.safeErrorText(
          error,
        )}`,
      );
    }
  }

  /**
   * Amaldagi sozlama. Bazada token bo'lsa — faqat u (env'ga QAYTILMAYDI);
   * bo'lmasa env. Qator yo'q → yoqilgan.
   */
  private effective(kind: TelegramBotKind): EffectiveBotConfig {
    const row = this.rows.get(kind);
    const enabled = row ? row.is_enabled !== false : true;
    const dbToken = typeof row?.token === 'string' ? row.token.trim() : '';
    if (dbToken) {
      return {
        token: isUsableBotToken(dbToken) ? dbToken : null,
        source: 'db',
        enabled,
      };
    }
    const envToken = String(this.env().tokens[kind] ?? '').trim();
    if (isUsableBotToken(envToken)) {
      return { token: envToken, source: 'env', enabled };
    }
    return { token: null, source: 'none', enabled };
  }

  private async ensureRow(
    kind: TelegramBotKind,
  ): Promise<TelegramBotSettingEntity> {
    const existing = this.rows.get(kind);
    if (existing) return existing;
    const saved = await this.repo.save(
      this.repo.create({ kind, token: null, is_enabled: true }),
    );
    this.rows.set(kind, saved);
    return saved;
  }

  private async validateNewToken(
    kind: TelegramBotKind,
    token: string,
  ): Promise<TelegramBotInfo> {
    if (!isValidBotTokenFormat(token)) {
      throw new BadRequestException(
        "Token formati noto'g'ri. BotFather bergan tokenni to'liq nusxalang (masalan: 123456789:AA...).",
      );
    }
    const other: TelegramBotKind = kind === 'notify' ? 'order' : 'notify';
    const otherId = botIdOfToken(this.effective(other).token);
    if (otherId && otherId === botIdOfToken(token)) {
      throw new BadRequestException(
        `Bu token «${TELEGRAM_BOT_LABELS[other]}»niki. Ikki bot bitta token bilan ishlay olmaydi — har biriga alohida bot kerak.`,
      );
    }
    try {
      return await this.probeToken(token);
    } catch (error) {
      const { kind: errorKind } = classifyBotError(error);
      if (errorKind === 'token_rejected') {
        throw new BadRequestException(
          "Telegram bu tokenni rad etdi. BotFather'dan yangi token olib, qayta kiriting.",
        );
      }
      this.logger.warn(
        `Yangi token tekshirilmadi (${kind}): ${this.safeErrorText(error)}`,
      );
      throw new ServiceUnavailableException(
        "Telegram bilan bog'lanib bo'lmadi — token tekshirilmadi va saqlanmadi. Birozdan keyin qayta urinib ko'ring.",
      );
    }
  }

  private assertKind(kind: string): TelegramBotKind {
    if (!isTelegramBotKind(kind)) {
      throw new NotFoundException(`Bunday bot yo'q: ${String(kind)}`);
    }
    return kind;
  }

  // ───────────────────────── ichki: ish holati ─────────────────────────

  private newSlot(kind: TelegramBotKind, bot: Telegraf<any>): BotSlot {
    return {
      kind,
      bot,
      launch: null,
      stopRequested: false,
      startAfterStop: false,
      retryTimer: null,
      retryAt: null,
      retryAttempt: 0,
      queue: Promise.resolve(),
      state: {
        status: 'stopped',
        username: null,
        bot_id: null,
        first_name: null,
        started_at: null,
        error_kind: null,
        error_status: null,
        last_error: null,
        error_at: null,
        last_check: null,
      },
    };
  }

  private enqueue<T>(kind: TelegramBotKind, fn: () => Promise<T>): Promise<T> {
    const slot = this.slots[kind];
    const run = slot.queue.then(() => fn());
    slot.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Tokenni bot nusxasiga JOYIDA yozadi. `bot.telegram` obyekti
   * almashtirilmaydi: `muteBotOutbound` / chiqish darvozasi va servislardagi
   * `@InjectBot` havolalari o'z kuchida qoladi. Faqat polling yo'q paytda
   * chaqiriladi (aks holda to'xtayotgan polling `getUpdates` ni yangi token
   * bilan yuborib, yangi pollingni 409 bilan yiqitishi mumkin).
   */
  private applyToken(slot: BotSlot, token: string): void {
    if (slot.launch) return;
    const telegram = slot.bot?.telegram as unknown as
      | { token: string }
      | undefined;
    if (!telegram) return;
    telegram.token = token;
    slot.bot.botInfo = undefined;
    (slot.bot as unknown as { botInfoCall?: unknown }).botInfoCall = undefined;
  }

  /**
   * CHIQISH DARVOZASI — superadmin botni o'chirsa, chiquvchi xabarlar ham
   * to'xtaydi (`sendMessage` xato otadi; chaqiruvchilardagi `try/catch`
   * buni tarmoq uzilishi kabi qabul qiladi — `muteBotOutbound` bilan bir
   * xil naqsh). Yoqilganda hech narsa o'zgarmaydi.
   */
  private installOutboundGate(kind: TelegramBotKind): void {
    type ApiClient = {
      callApi: (method: string, ...rest: unknown[]) => Promise<unknown>;
    } & Record<string, unknown>;
    const telegram = this.slots[kind].bot?.telegram as unknown as
      | ApiClient
      | undefined;
    if (!telegram || typeof telegram.callApi !== 'function') return;
    if (telegram[GATE_FLAG]) return;
    telegram[GATE_FLAG] = true;
    const original = telegram.callApi.bind(telegram);
    telegram.callApi = (method: string, ...rest: unknown[]) => {
      if (!this.effective(kind).enabled) {
        return Promise.reject(
          new Error(
            `Telegram bot o'chirilgan (${kind}) — '${method}' yuborilmadi.`,
          ),
        );
      }
      return original(method, ...rest);
    };
  }

  private setStatus(
    slot: BotSlot,
    status: TelegramBotStatus,
    extra: Partial<BotRuntimeState> = {},
  ): void {
    slot.state = { ...slot.state, status, ...extra };
  }

  private async startNow(kind: TelegramBotKind): Promise<void> {
    const slot = this.slots[kind];
    this.clearRetry(slot);
    const eff = this.effective(kind);
    const noError = {
      error_kind: null,
      error_status: null,
      last_error: null,
      error_at: null,
    };

    if (!this.env().botsEnabled) {
      this.setStatus(slot, 'env_disabled', { started_at: null, ...noError });
      return;
    }
    if (!eff.enabled) {
      this.setStatus(slot, 'disabled', { started_at: null, ...noError });
      return;
    }
    if (!eff.token) {
      this.setStatus(slot, 'no_token', { started_at: null, ...noError });
      return;
    }
    if (slot.launch) {
      if (slot.stopRequested) {
        // Oldingi polling hali to'xtamagan — u tugagach o'zi ishga tushadi.
        slot.startAfterStop = true;
        this.setStatus(slot, 'stopping');
      }
      return;
    }

    this.applyToken(slot, eff.token);
    slot.stopRequested = false;
    slot.startAfterStop = false;
    this.setStatus(slot, 'starting', { started_at: null, ...noError });

    let markStarted: () => void = () => undefined;
    const started = new Promise<void>((resolve) => (markStarted = resolve));

    let launching: Promise<void>;
    try {
      launching = slot.bot.launch({ dropPendingUpdates: true }, () => {
        // getMe o'tdi; deleteWebhook va polling hali oldinda.
        if (slot.stopRequested) throw new Error(STOPPED_BEFORE_POLLING);
        const info = slot.bot.botInfo;
        slot.retryAttempt = 0;
        this.setStatus(slot, 'running', {
          username: info?.username ?? slot.state.username,
          bot_id: info?.id ?? slot.state.bot_id,
          first_name: info?.first_name ?? slot.state.first_name,
          started_at: Date.now(),
          ...noError,
        });
        this.logger.log(
          `✅ ${TELEGRAM_BOT_LABELS[kind]} ishga tushdi${
            info?.username ? ` (@${info.username})` : ''
          }`,
        );
        markStarted();
      });
    } catch (error) {
      launching = Promise.reject(error);
    }

    slot.launch = launching
      .then(
        () => this.onLaunchSettled(slot, null),
        (error) => this.onLaunchSettled(slot, error),
      )
      .finally(() => markStarted());

    await Promise.race([started, delay(START_WAIT_MS)]);
  }

  private onLaunchSettled(slot: BotSlot, error: unknown): void {
    slot.launch = null;
    const requested = slot.stopRequested;
    slot.stopRequested = false;

    if (requested) {
      this.setStatus(slot, this.idleStatus(slot.kind), { started_at: null });
      if (slot.startAfterStop) {
        slot.startAfterStop = false;
        void this.enqueue(slot.kind, () => this.startNow(slot.kind));
      }
      return;
    }

    const { kind: errorKind, status } = error
      ? classifyBotError(error)
      : { kind: 'unknown' as BotErrorKind, status: null };
    const message = error
      ? this.safeErrorText(error)
      : "Polling kutilmaganda to'xtadi";
    this.setStatus(slot, 'error', {
      started_at: null,
      error_kind: errorKind,
      error_status: status,
      last_error: message,
      error_at: Date.now(),
    });
    this.logger.error(
      `❌ ${TELEGRAM_BOT_LABELS[slot.kind]} to'xtadi [${errorKind}]: ${message}`,
    );
    // Token rad etilgan / noma'lum xato — qayta urinish befoyda, superadmin
    // yangi token kiritadi yoki «Qayta ishga tushirish» bosadi.
    if (errorKind !== 'token_rejected' && errorKind !== 'unknown') {
      this.scheduleRetry(slot);
    }
  }

  /** Pollingni to'xtatadi. `true` — to'liq to'xtadi, `false` — vaqt chegarasi. */
  private async stopNow(kind: TelegramBotKind): Promise<boolean> {
    const slot = this.slots[kind];
    this.clearRetry(slot);
    slot.startAfterStop = false;
    const current = slot.launch;
    if (!current) return true;
    slot.stopRequested = true;
    this.setStatus(slot, 'stopping');
    try {
      slot.bot.stop('beepost-admin');
    } catch {
      // getMe bosqichida polling hali yo'q — `onLaunch` to'xtatadi.
    }
    return Promise.race([
      current.then(() => true),
      delay(STOP_WAIT_MS).then(() => false),
    ]);
  }

  private scheduleRetry(slot: BotSlot): void {
    this.clearRetry(slot);
    const wait =
      RETRY_DELAYS_MS[Math.min(slot.retryAttempt, RETRY_DELAYS_MS.length - 1)];
    slot.retryAttempt += 1;
    slot.retryAt = Date.now() + wait;
    const timer = setTimeout(() => {
      slot.retryTimer = null;
      slot.retryAt = null;
      void this.enqueue(slot.kind, () => this.startNow(slot.kind));
    }, wait);
    timer.unref?.();
    slot.retryTimer = timer;
  }

  private clearRetry(slot: BotSlot): void {
    if (slot.retryTimer) clearTimeout(slot.retryTimer);
    slot.retryTimer = null;
    slot.retryAt = null;
  }

  /** Polling yo'q paytdagi holat (sozlamaga qarab). */
  private idleStatus(kind: TelegramBotKind): TelegramBotStatus {
    const eff = this.effective(kind);
    if (!this.env().botsEnabled) return 'env_disabled';
    if (!eff.enabled) return 'disabled';
    if (!eff.token) return 'no_token';
    return 'stopped';
  }

  /** Xato matni: token yashirilgan, 200 belgigacha. */
  private safeErrorText(error: unknown): string {
    const raw =
      error && typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message)
        : String(error);
    const known = [
      ...TELEGRAM_BOT_KINDS.map((k) => this.rows.get(k)?.token),
      ...Object.values(this.env().tokens),
    ].filter((token) => isUsableBotToken(token));
    return clipText(redactBotToken(raw, known));
  }

  private toPublic(kind: TelegramBotKind): TelegramBotPublicView {
    const eff = this.effective(kind);
    const env = this.env();
    const slot = this.slots[kind];
    const s = slot.state;
    return {
      kind,
      label: TELEGRAM_BOT_LABELS[kind],
      is_enabled: eff.enabled,
      token_set: Boolean(eff.token),
      token_source: eff.source,
      token_last4: tokenLast4(eff.token),
      env_token_set: isUsableBotToken(env.tokens[kind]),
      bots_enabled_env: env.botsEnabled,
      status: s.status,
      username: s.username,
      bot_id: s.bot_id,
      first_name: s.first_name,
      started_at: s.started_at,
      error_kind: s.error_kind,
      error_status: s.error_status,
      last_error: s.last_error,
      error_at: s.error_at,
      last_check: s.last_check,
      retry_at: slot.retryAt,
      bot_url: botUrl(s.username),
      add_to_group_url: kind === 'notify' ? addToGroupUrl(s.username) : null,
      web_app_url: kind === 'order' ? env.webAppUrl : null,
      updated_at: this.rows.get(kind)?.updated_at ?? null,
    };
  }
}
