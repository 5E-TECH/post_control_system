// Beepost - Server App Module v3
import { HealthController } from './health/health.controller';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import config from 'src/config';
import { UsersModule } from './users/users.module';
import { ProductModule } from './product/product.module';
import { JwtModule } from '@nestjs/jwt';
import { CashBoxModule } from './cash-box/cash-box.module';
import { RegionModule } from './region/region.module';
import { DistrictModule } from './district/district.module';
import { CashboxHistoryModule } from './cashbox-history/cashbox-history.module';
import { LoggerModule } from 'src/logger/logger.module';
import { PostModule } from './post/post.module';
import { OrderModule } from './order/order.module';
import { AiBalanceModule } from './ai-balance/ai-balance.module';
import { OrderGateaway } from './socket/order.gateaway';
import { DashboardModule } from './dashboard/dashboard.module';
import { PrinterModule } from './printer/printer.module';
import { BotModule } from './bots/notify-bot/bot.module';
import { OrderBotModule } from './bots/order_create-bot/order-bot.module';
import { TelegramBotsModule } from './bots/bot-settings/telegram-bots.module';
import { ExternalProxyModule } from './external-proxy/external-proxy.module';
import { ExternalIntegrationModule } from './external-integration/external-integration.module';
import { IntegrationSyncModule } from './integration-sync/integration-sync.module';
import { ExtraCostModule } from './extra-cost/extra-cost.module';
import { MarketHandoverModule } from './market-handover/market-handover.module';
import { ActivityLogModule } from './activity-log/activity-log.module';
import { LdgCargoModule } from './ldg-cargo/ldg-cargo.module';
import { ElchiCargoModule } from './elchi-cargo/elchi-cargo.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { InvestorModule } from './investor/investor.module';
import { AiFinanceModule } from './ai-finance/ai-finance.module';
import { AiUsageModule } from './ai-usage/ai-usage.module';
import { CarrierModule } from './carrier/carrier.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    // Rate-limiting infratuzilmasi. GLOBAL guard QO'YILMAGAN (shtatli bulk
    // amallar buzilmasin) — faqat login endpointida @Throttle+ThrottlerGuard
    // ishlatiladi (brute-force himoyasi). ttl millisekundda.
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }]),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: config.DB_URL,
      // universal path: src yoki dist uchun ishlaydi
      entities: [__dirname + '/../core/entity/*.entity{.ts,.js}'],
      autoLoadEntities: true,
      synchronize: false,
      // Connection Pool sozlamalari - yuqori yuklanish uchun
      extra: {
        // Har bir ulanish sessiyasi TZ'sini Asia/Tashkent'ga qadaymiz — vaqt-zona
        // bog'liq so'rovlar (kunlik hisobotlar, investor foydasi) muhitdan (dev/UTC
        // Docker/managed Postgres) qat'i nazar bir xil natija bersin.
        options: '-c timezone=Asia/Tashkent',
        // Maksimal ulanishlar soni (default: 10)
        max: 50,
        // Minimal ulanishlar soni
        min: 5,
        // Ulanish olishga kutish vaqti (ms)
        connectionTimeoutMillis: 10000,
        // Bo'sh ulanishni yopish vaqti (ms)
        idleTimeoutMillis: 30000,
      },
      // Query timeout (30 sekund)
      maxQueryExecutionTime: 30000,
      // Logging (development uchun)
      logging:
        process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    }),
    JwtModule.register({ global: true }),
    ActivityLogModule,
    UsersModule,
    ProductModule,
    CashBoxModule,
    RegionModule,
    DistrictModule,
    CashboxHistoryModule,
    PostModule,
    OrderModule,
    AiBalanceModule,
    BotModule,
    OrderBotModule,
    // Botlarni platformadan boshqarish (token, yoqish/o'chirish, qayta ishga tushirish).
    TelegramBotsModule,
    DashboardModule,
    LoggerModule,
    PrinterModule,
    ExternalProxyModule,
    ExternalIntegrationModule,
    IntegrationSyncModule,
    ExtraCostModule,
    MarketHandoverModule,
    LdgCargoModule,
    ElchiCargoModule,
    MarketplaceModule,
    InvestorModule,
    AiFinanceModule,
    AiUsageModule,
    // Tashqi yetkazuvchi (Carrier API, `/api/v1/carrier/*`) — Elchi bilan bir xil kontrakt.
    CarrierModule,
  ],
  controllers: [HealthController],
  providers: [OrderGateaway],
})
export class AppModule {}
