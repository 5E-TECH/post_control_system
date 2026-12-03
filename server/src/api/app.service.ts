import { NestFactory } from '@nestjs/core';
import { HttpStatus, ValidationPipe, HttpException } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AllExceptionsFilter } from 'src/infrastructure/lib/exception/all.exception.filter';
import { requestContextMiddleware } from 'src/common/middleware/request-context.middleware';
import config from 'src/config';
import * as express from 'express';
import helmet from 'helmet';
import { MyLogger } from 'src/logger/logger.service';
import { AppModule } from './app.module';
import { assertProofStorageConfigured } from './extra-cost/proof-storage.const';
import { CarrierModule } from './carrier/carrier.module';
import {
  CARRIER_API_KEY_SCHEME,
  setupCarrierSwagger,
} from './carrier/carrier-swagger';

export default class Application {
  public static async main(): Promise<void> {
    // ⚠️ XAVFSIZLIK SHARTI: TypeORM synchronize HECH QACHON true bo'lmasligi kerak.
    // Aks holda ustun tipi o'zgartirilsa, TypeORM DROP+ADD qiladi va PUL/BALANS
    // ma'lumotlari yo'qoladi (oldin shunday bo'lgan: 2026-04-02 incident).
    // Migration ishlatilsin: `npm run migration:run`.
    if (process.env.TYPEORM_SYNCHRONIZE === 'true') {
      console.error(
        "❌ FATAL: TYPEORM_SYNCHRONIZE=true bilan ishga tushirib bo'lmaydi. " +
          'Migration ishlatilsin (npm run migration:run).',
      );
      process.exit(1);
    }
    if (!process.env.NODE_ENV) {
      console.warn(
        "⚠️  NODE_ENV o'rnatilmagan. Production deploy uchun NODE_ENV=production majburiy.",
      );
    }

    /**
     * ⚠️ JWT KALITLARI MAJBURIY (2026-12-03 audit, ops-9).
     *
     * `config` qiymatni `String(process.env.X)` bilan o'qiydi — o'zgaruvchi
     * yo'q bo'lsa kalit AYNAN `'undefined'` satriga aylanadi. Server jimgina
     * ko'tarilib, tokenlarni shu hammaga ma'lum "kalit" bilan imzolardi:
     * istalgan odam o'zini superadmin qilib token yasay olardi. Serverni
     * ko'chirishda bitta qator unutilsa yetarli edi.
     *
     * Faqat kalit UMUMAN yo'q bo'lsa to'xtatamiz; qisqa kalit — ogohlantirish
     * (prodni to'satdan ko'tarilmay qolishiga olib kelmaslik uchun).
     */
    for (const name of ['ACCESS_TOKEN_KEY', 'REFRESH_TOKEN_KEY']) {
      const value = (process.env[name] ?? '').trim();
      if (!value || value === 'undefined' || value === 'null') {
        console.error(
          `❌ FATAL: ${name} o'rnatilmagan. Busiz tokenlar taxmin qilinadigan ` +
            "kalit bilan imzolanadi — server ko'tarilmaydi.",
        );
        process.exit(1);
      }
      if (value.length < 32) {
        console.warn(
          `⚠️  ${name} qisqa (${value.length} belgi). Kamida 32 belgili tasodifiy kalit tavsiya etiladi.`,
        );
      }
    }

    /**
     * ⚠️ PRODDA BOTLAR JIMGINA O'CHIB QOLMASIN — yuqoridagilar bilan
     * bir xil sabab: jimgina noto'g'ri ishlashdan ko'ra umuman
     * ko'tarilmagan yaxshi.
     *
     * `BOTS_ENABLED=false` LOKAL uchun (`.env.example`), lekin prodda u
     * buyurtma oqimini to'xtatadi va HECH QANDAY XATO BERMAYDI:
     *   · polling boshlanmaydi (`launchOptions: false`);
     *   · chiquvchi chaqiruvlar xato otadi, mavjud `try/catch` lar esa
     *     ularni tarmoq uzilishi deb YUTADI.
     * Ya'ni ilova "active", deploy yashil, botlar jim. Buni sezish uchun
     * hozircha yagona signal — bitta `logger.warn`.
     *
     * Xavf real: `.env.example` da bu satr `false` bilan turadi (lokal
     * onboarding uchun ataylab), va `cp .env.example .env` server qayta
     * qurilganda odatiy harakat.
     *
     * ⚠️ ATAYLAB O'CHIRISH YO'LI QOLDIRILDI. Telegram tomonidagi incident
     * vaqtida botlarni vaqtincha o'chirish kerak bo'lishi mumkin — buning
     * uchun IKKINCHI, ongli kalit: `BOTS_DISABLED_ACK=i-know`. Tasodifan
     * yozilmaydigan qiymat.
     */
    if (
      !config.BOTS_ENABLED &&
      process.env.NODE_ENV === 'production' &&
      process.env.BOTS_DISABLED_ACK !== 'i-know'
    ) {
      console.error(
        "❌ FATAL: PRODDA BOTS_ENABLED=false — Telegram botlar O'CHIRILGAN " +
          "bo'lardi (buyurtma oqimi to'xtaydi, xato esa chiqmaydi).\n" +
          "   · Tasodifan bo'lsa: server/.env dan BOTS_ENABLED satrini " +
          "OLIB TASHLANG (default = YOQILGAN).\n" +
          "   · Ataylab bo'lsa: BOTS_DISABLED_ACK=i-know qo'shing.",
      );
      process.exit(1);
    }

    // ⚠️ ISBOT SAQLASH JOYI — yuqoridagi bilan bir xil sabab: jimgina noto'g'ri
    // ishlashdan ko'ra umuman ko'tarilmagan yaxshi. Qo'shimcha xarajat isboti
    // pul nizosining yagona dalili; u deploy papkasi ichiga yozilsa, har
    // relizda o'chib ketadi va bahsni hal qilib bo'lmay qoladi.
    try {
      assertProofStorageConfigured();
    } catch (e) {
      console.error(e instanceof Error ? e.message : String(e));
      process.exit(1);
    }

    // Telegram bot timeout xatoliklari serverni crash qilmasligi uchun
    process.on('unhandledRejection', (reason: any) => {
      const message = reason?.message || String(reason);
      if (
        message.includes('ETIMEDOUT') ||
        message.includes('ECONNREFUSED') ||
        message.includes('getMe')
      ) {
        console.warn(
          `⚠️  Telegram bot ulanish xatosi (server davom etmoqda): ${message}`,
        );
      } else {
        console.error('Unhandled Rejection:', reason);
      }
    });

    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
      bufferLogs: true,
    });

    // ✅ HAQIQIY mijoz IP manzili (audit-log uchun kritik).
    // Node localhost:PORT'da tinglaydi, oldida nginx reverse-proxy turadi va
    // /api/v1/* ni 127.0.0.1'ga uzatadi. `trust proxy` o'rnatilmasa Express
    // req.ip'ni loopback (::ffff:127.0.0.1) deb biladi — shuning uchun HOZIR
    // barcha loglarda IP 127.0.0.1 bo'lib chiqadi.
    //
    // 'loopback' — FAQAT loopback (nginx bir xil hostda) hop'iga ishonadi.
    // Bu X-Forwarded-For'ni soxtalashtirishdan himoya qiladi: uzoqdagi mijoz
    // o'zini ishonchli proksi qilib ko'rsatolmaydi, natijada req.ip
    // X-Forwarded-For zanjiridagi HAQIQIY mijoz manzilini qaytaradi.
    //
    // ⚠️ nginx tomonida quyidagi header uzatilishi SHART, aks holda IP baribir
    // loopback bo'ladi (kod emas, nginx sozlamasi):
    //   proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    //   proxy_set_header X-Real-IP       $remote_addr;
    app.set('trust proxy', 'loopback');

    // Logger chiqadi
    const myLogger = app.get(MyLogger);
    app.useLogger(myLogger);

    // ✅ LDG webhook uchun RAW body (HMAC-SHA256 imzo tekshirish original byte
    // streamni talab qiladi — JSON.stringify qayta tikkanida boshqa hash chiqadi).
    // Bu express.json() dan OLDIN turishi shart.
    app.use(
      '/api/v1/ldg/webhook',
      // Bitta hodisa bir necha KB — 1 MB yetarli (audit integrations-5).
      express.raw({ type: 'application/json', limit: '1mb' }),
    );

    // ✅ Elchi webhook uchun ham RAW body — xuddi shu sabab (HMAC-SHA256 imzo
    // original byte streamni talab qiladi). Bu ham express.json() dan OLDIN.
    app.use(
      '/api/v1/elchi/webhook',
      // Bitta hodisa bir necha KB — 1 MB yetarli (audit integrations-5).
      express.raw({ type: 'application/json', limit: '1mb' }),
    );

    // ✅ Body size limit (katta JSON payloadlar uchun - external orders)
    app.use(express.json({ limit: '50mb' }));
    app.use(express.urlencoded({ limit: '50mb', extended: true }));

    // ✅ Static files (uploads)
    const uploadDir = 'home/ubuntu/uploads';
    app.use('/uploads', express.static(uploadDir));

    // Public folder (agar bo'lsa)
    app.use(express.static('public'));

    // 🛡️ Xavfsizlik headerlari (helmet) — KONSERVATIV sozlama.
    // CSP va COEP ATAYLAB o'chirilgan: statik/rasm/CDN yuklanishini buzmaslik uchun.
    // CORP=cross-origin — /uploads rasmlari boshqa origin (frontend/bot)dan yuklanaversin.
    // Beradi: HSTS (prod), X-Content-Type-Options, frameguard, va h.k.
    app.use(
      helmet({
        contentSecurityPolicy: false,
        crossOriginEmbedderPolicy: false,
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      }),
    );

    // Global filters, pipes, cors
    app.useGlobalFilters(new AllExceptionsFilter());
    app.use(cookieParser());

    // ✅ Request-kontekst (AsyncLocalStorage) — har bir so'rovning IP/qurilma
    // ma'lumotini do'konga yozadi. Shu tufayli ActivityLogService.log() har bir
    // amalga (sotuv, bekor, kassa...) IP/qurilma'ni AVTOMATIK qo'shadi.
    // cookie-parser'dan keyin, guard/handler'dan oldin turishi shart.
    app.use(requestContextMiddleware);
    app.enableCors({
      origin: true,
      credentials: true,
    });

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        transform: true, // DTO ga avtomatik transform qilish
        exceptionFactory: (errors) => {
          // Validation errorlarini tushunarli formatga o'tkazamiz
          const messages = errors.map((error) => {
            const constraints = error.constraints || {};
            // Barcha constraint messagelarni olib, birinchisini qaytaramiz
            const constraintMessages = Object.values(constraints);
            return constraintMessages.length > 0
              ? constraintMessages.join(', ')
              : `${error.property} - noto'g'ri qiymat`;
          });

          return new HttpException(
            {
              statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
              message: messages,
              error: "Ma'lumotlar validatsiyadan o'tmadi",
            },
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        },
      }),
    );

    // Prefix & Swagger
    const api = 'api/v1';
    app.setGlobalPrefix(api);

    const config_swagger = new DocumentBuilder()
      .setTitle('Post Control System API')
      .setDescription('API for post delivery management')
      .setVersion('1.0.0')
      .addBearerAuth()
      // Carrier API (`/carrier/*`) `@ApiSecurity('carrier-api-key')` shu
      // sxemaga ishora qiladi — ichki hujjatda ham "Authorize" ishlasin.
      .addApiKey(
        { type: 'apiKey', name: 'X-Api-Key', in: 'header' },
        CARRIER_API_KEY_SCHEME,
      )
      .build();

    // Swagger faqat production'dan tashqarida ochiladi. Productionда API
    // hujjati va sxema oshkor qilinmasligi uchun NODE_ENV=production bo'lishi shart.
    if (process.env.NODE_ENV !== 'production') {
      const documentFactory = () =>
        SwaggerModule.createDocument(app, config_swagger);
      SwaggerModule.setup(api, app, documentFactory());
    }

    // 💼 Carrier API uchun ALOHIDA Swagger (`/api/v1/carrier-docs`) — tashqi
    // yetkazuvchi faqat o'z kontraktini ko'radi. Production'da faqat
    // `CARRIER_DOCS_ENABLED` + `CARRIER_DOCS_PASSWORD` bilan, Basic auth
    // ortida. O'z try/catch'ida: hujjat xatosi API'ning o'zini to'xtatmasin.
    try {
      const carrierDocs = setupCarrierSwagger(app, {
        include: [CarrierModule],
      });
      myLogger.log(`Carrier API Swagger: ${carrierDocs}`, 'Bootstrap');
    } catch (e) {
      myLogger.error(
        `Carrier API Swagger ulanmadi: ${e instanceof Error ? e.message : String(e)}`,
        e instanceof Error ? e.stack : undefined,
        'Bootstrap',
      );
    }

    /**
     * ⚠️ YUMSHOQ TO'XTASH (audit ops-6). systemd restart SIGTERM yuboradi;
     * avval jarayon darhol o'lib, yarim bajarilgan so'rovlar uzilardi.
     * Endi Nest ulanishlarni yopadi, cron/botlarni to'xtatadi va bazadan
     * toza uziladi. Biror ilgak osilib qolsa ham restart cho'zilmasligi
     * uchun 15 soniyadan keyin majburan chiqiladi.
     */
    app.enableShutdownHooks();
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      process.once(signal, () => {
        setTimeout(() => process.exit(0), 15_000).unref();
      });
    }

    // Start
    await app.listen(config.PORT);
    myLogger.log(
      `🚀 Server running on http://localhost:${config.PORT}`,
      'Bootstrap',
    );
  }
}
