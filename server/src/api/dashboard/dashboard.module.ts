import { Module } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardHotService } from './dashboard-hot.service';
import { DashboardController } from './dashboard.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntity } from 'src/core/entity/order.entity';
import { OrderService } from '../order/order.service';
import { OrderItemEntity } from 'src/core/entity/order-item.entity';
import { ProductEntity } from 'src/core/entity/product.entity';
import { CashEntity } from 'src/core/entity/cash-box.entity';
import { CashboxHistoryEntity } from 'src/core/entity/cashbox-history.entity';
import { UserEntity } from 'src/core/entity/users.entity';
import { PostEntity } from 'src/core/entity/post.entity';
import { OrderGateaway } from '../socket/order.gateaway';
import { MyLogger } from 'src/logger/logger.service';
import { BotModule } from '../bots/notify-bot/bot.module';
import { TelegramEntity } from 'src/core/entity/telegram-market.entity';
import { OrderBotModule } from '../bots/order_create-bot/order-bot.module';
import { OrderBotService } from '../bots/order_create-bot/order-bot.service';
import { Token } from 'src/infrastructure/lib/token-generator/token';
import { BcryptEncryption } from 'src/infrastructure/lib/bcrypt';
import { ExternalIntegrationModule } from '../external-integration/external-integration.module';
import { IntegrationSyncModule } from '../integration-sync/integration-sync.module';
import { ExtraCostModule } from '../extra-cost/extra-cost.module';
import { CourierPenaltyModule } from '../courier-penalty/courier-penalty.module';
import { MarketplaceModule } from '../marketplace/marketplace.module';

@Module({
  imports: [
    MarketplaceModule,
    TypeOrmModule.forFeature([
      OrderItemEntity,
      OrderEntity,
      ProductEntity,
      CashEntity,
      CashboxHistoryEntity,
      UserEntity,
      PostEntity,
      TelegramEntity,
    ]),
    BotModule,
    OrderBotModule,
    ExternalIntegrationModule,
    IntegrationSyncModule,
    // ⚠️ SHART: bu modul `OrderService` ni O'Z provideri sifatida qayta
    // quradi (yuqoridagi `providers` ro'yxati), ya'ni `OrderService`
    // konstruktoridagi HAR BIR bog'liqlik shu injectorda ham topilishi kerak.
    // Aks holda NestJS ishga tushishda yiqiladi — typecheck buni ushlamaydi.
    ExtraCostModule,
    CourierPenaltyModule,
  ],
  controllers: [DashboardController],
  providers: [
    DashboardService,
    DashboardHotService,
    OrderService,
    OrderGateaway,
    MyLogger,
    OrderBotService,
    Token,
    BcryptEncryption,
  ],
  exports: [MyLogger],
})
export class DashboardModule {}
