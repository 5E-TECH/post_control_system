/// <reference types="jest" />
import * as fs from 'fs';
import * as path from 'path';
import { Order_status, Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { redactPii, redactedJson } from './redact-pii.util';
import { CashBoxService } from 'src/api/cash-box/cash-box.service';
import { OrderService } from 'src/api/order/order.service';
import { UserService } from 'src/api/users/users.service';
import { ActivityLogController } from 'src/api/activity-log/activity-log.controller';

/**
 * 2026-12-03 audit — "Kichik" darajadagi tuzatishlar.
 */

const src = (rel: string) =>
  fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
const methodBody = (code: string, name: string) => {
  const start = code.indexOf(`  async ${name}(`);
  if (start < 0) throw new Error(`method not found: ${name}`);
  const next = code.indexOf('\n  async ', start + 10);
  return code.slice(start, next < 0 ? undefined : next);
};

describe("integrations-13: jurnalga mijoz ma'lumoti yozilmaydi", () => {
  it('ism, telefon, manzil yashiriladi; tuzilma va raqamlar qoladi', () => {
    const body = {
      receiver: {
        name: 'Ali Valiyev',
        phone: '+998901234567',
        address: 'Chilonzor 5',
      },
      cod_amount: 250000,
      items: [{ title: 'Kitob', qty: 2 }],
    };
    expect(redactPii(body)).toEqual({
      receiver: { name: '***', phone: '***', address: '***' },
      cod_amount: 250000,
      items: [{ title: 'Kitob', qty: 2 }],
    });
    const line = redactedJson(body);
    expect(line).not.toContain('Ali');
    expect(line).not.toContain('901234567');
    expect(redactedJson({ x: 'a'.repeat(1000) }, 50)).toHaveLength(50);
  });
});

describe("money-6: kartasiz to'lov tasodifiy kartaga yozilmaydi", () => {
  it("applyCardDelta bo'sh karta id bilan xato beradi va hech narsani qulflamaydi", async () => {
    const svc = Object.create(CashBoxService.prototype) as unknown as {
      applyCardDelta: (
        m: unknown,
        c: unknown,
        id: string | null,
        d: number,
      ) => Promise<unknown>;
    };
    const manager = { findOne: jest.fn(), save: jest.fn() };
    await expect(
      svc.applyCardDelta(manager, { id: 'main' }, null, -100),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect(manager.findOne).not.toHaveBeenCalled();
  });

  it.each(['spendMoney', 'fillTheCashbox', 'paySalary'])(
    "%s: to'lov turi ko'rsatilmasa naqd deb olinadi",
    (name) => {
      expect(methodBody(src('api/cash-box/cash-box.service.ts'), name)).toMatch(
        /\.type = \w+\.type \?\? PaymentMethod\.CASH;/,
      );
    },
  );
});

describe("orders-12: tasdiqlangan bot buyurtmasi qayta CREATED bo'lmaydi", () => {
  function makeSvc(affected: number) {
    const qb: Record<string, jest.Mock> = {};
    for (const m of ['update', 'set', 'where', 'andWhere'])
      qb[m] = jest.fn(() => qb);
    qb.execute = jest.fn().mockResolvedValue({ affected });
    const manager = {
      findOne: jest.fn().mockResolvedValue({
        id: 'o-1',
        user_id: 'm-1',
        status: Order_status.CREATED,
        create_bot_messages: [],
      }),
      find: jest
        .fn()
        .mockResolvedValue([{ group_id: '-100', group_type: 'create' }]),
      createQueryBuilder: jest.fn(() => qb),
      update: jest.fn(),
    };
    const svc = Object.create(OrderService.prototype) as OrderService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      dataSource: { manager },
      orderBotService: {
        sendOrderForApproval: jest
          .fn()
          .mockResolvedValue({ sentMessage: { chatId: -100, messageId: 7 } }),
      },
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });
    return { svc, qb, manager };
  }

  it("status FAQAT yuborish davomida o'zgarmagan bo'lsa qo'yiladi", async () => {
    const { svc, qb } = makeSvc(1);
    await expect(svc.dispatchOrderForApproval('o-1')).resolves.toBe('created');
    expect(qb.andWhere).toHaveBeenCalledWith('status = :entryStatus', {
      entryStatus: Order_status.CREATED,
    });
  });

  it("kimdir allaqachon tasdiqlagan bo'lsa — status tegilmaydi, faqat xabar havolalari saqlanadi", async () => {
    const { svc, manager } = makeSvc(0);
    await expect(svc.dispatchOrderForApproval('o-1')).resolves.toBe('new');
    const [, , patch] = manager.update.mock.calls[0];
    expect(patch).toEqual({
      create_bot_messages: [{ chatId: -100, messageId: 7 }],
    });
  });
});

describe("data-6: ro'yxat sahifalari cheklangan", () => {
  it("jurnal: 100 000 so'ralsa ham 200 dan oshmaydi", () => {
    const service = { getAllLogs: jest.fn(), getLogsByEntity: jest.fn() };
    const ctrl = new ActivityLogController(service as never);
    ctrl.getEntityLogs('order', 'o-1', 1, 100000);
    expect(service.getLogsByEntity).toHaveBeenCalledWith(
      'order',
      'o-1',
      1,
      200,
    );
  });

  it('myNewOrders va kassa tarixi chegaralangan', () => {
    expect(
      methodBody(src('api/order/order.service.ts'), 'myNewOrders'),
    ).toContain('limit = Math.min(Math.max(1, Number(limit) || 10), 100);');
    expect(
      methodBody(
        src('api/cashbox-history/cashbox-history.service.ts'),
        'findAll',
      ),
    ).toContain('take: 500');
  });
});

describe('data-7 / orders-9: parallel bosishlar navbat bilan', () => {
  it('openShift tekshiruv va yozuvni bitta qulf ostida bajaradi', () => {
    const body = methodBody(
      src('api/cash-box/cash-box.service.ts'),
      'openShift',
    );
    expect(body).toContain('pg_advisory_xact_lock(hashtext($1))');
    expect(body).toContain('this.dataSource.transaction(');
  });

  it('receiveNewOrders buyurtma qatorlarini NEW tekshiruvidan OLDIN qulflaydi', () => {
    const body = methodBody(
      src('api/order/order.service.ts'),
      'receiveNewOrders',
    );
    const lockAt = body.indexOf('FOR UPDATE');
    const checkAt = body.indexOf("'order.status = :status'");
    expect(lockAt).toBeGreaterThan(0);
    expect(lockAt).toBeLessThan(checkAt);
  });
});

describe("data-9: operator komissiyasi butun so'mda", () => {
  it('ikkala hisoblash joyida Math.round bor', () => {
    const code = src('api/order/order.service.ts');
    expect(
      code.match(/const earningAmount: number = Math\.round\(/g),
    ).toHaveLength(2);
  });
});

describe('security-12: jonli kanal mijozdan xabar qabul qilmaydi', () => {
  it("'order_sold' qayta tarqatuvchisi yo'q", () => {
    const code = src('api/socket/order.gateaway.ts');
    expect(code).not.toContain('@SubscribeMessage');
  });
});

describe('ops-13: jurnallar cheklangan va stack yoziladi', () => {
  it('fayl transportlarida maxsize/maxFiles, formatda trace', () => {
    const code = src('logger/logger.module.ts');
    expect(code.match(/maxsize: LOG_MAX_BYTES/g)).toHaveLength(2);
    expect(code.match(/maxFiles: LOG_MAX_FILES/g)).toHaveLength(2);
    expect(code).toContain('withTrace({ message, trace, stack })');
  });
});

describe('security-10: parol/telefon faqat joriy parol bilan', () => {
  const USER = { id: 'u-1', role: Roles.ADMIN } as JwtPayload;
  function makeSvc(currentMatches: boolean) {
    const qb: Record<string, jest.Mock> = {};
    for (const m of ['addSelect', 'where']) qb[m] = jest.fn(() => qb);
    qb.getOne = jest.fn().mockResolvedValue({ id: 'u-1', password: 'HASH' });
    const userRepo = {
      findOne: jest
        .fn()
        // 1) o'z profili, 2) "telefon boshqada bormi" — yo'q, 3) yangilangan profil
        .mockResolvedValueOnce({
          id: 'u-1',
          name: 'A',
          phone_number: '+998901112233',
        })
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: 'u-1',
          name: 'A',
          phone_number: '+998901112233',
        }),
      createQueryBuilder: jest.fn(() => qb),
      save: jest.fn(),
    };
    const svc = Object.create(UserService.prototype) as UserService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      userRepo,
      bcrypt: {
        compare: jest.fn().mockResolvedValue(currentMatches),
        encrypt: jest.fn().mockResolvedValue('NEW'),
      },
      activityLog: { log: jest.fn() },
    });
    return { svc, userRepo };
  }

  it("joriy parolsiz yangi parol qo'yib bo'lmaydi", async () => {
    const { svc, userRepo } = makeSvc(true);
    await expect(
      svc.selfUpdate(USER, { password: 'yangiparol' }),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect(userRepo.save).not.toHaveBeenCalled();
  });

  it("joriy parol noto'g'ri bo'lsa rad etiladi", async () => {
    const { svc, userRepo } = makeSvc(false);
    await expect(
      svc.selfUpdate(USER, {
        password: 'yangiparol',
        current_password: 'xato',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(userRepo.save).not.toHaveBeenCalled();
  });

  it("telefon raqami o'zgarmasa (forma uni har doim yuboradi) joriy parol so'ralmaydi", async () => {
    const { svc, userRepo } = makeSvc(false);
    await svc.selfUpdate(USER, { phone_number: '+998901112233', name: 'B' });
    expect(userRepo.save).toHaveBeenCalled();
  });

  it("to'g'ri joriy parol bilan yangi parol saqlanadi", async () => {
    const { svc, userRepo } = makeSvc(true);
    await svc.selfUpdate(USER, {
      password: 'yangiparol',
      current_password: 'eski',
    });
    expect(userRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'NEW' }),
    );
  });
});
