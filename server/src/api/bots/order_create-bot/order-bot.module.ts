import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from 'src/core/entity/users.entity';
import { TelegramEntity } from 'src/core/entity/telegram-market.entity';
import { OrderEntity } from 'src/core/entity/order.entity';
import { OrderItemEntity } from 'src/core/entity/order-item.entity';
import { ProductEntity } from 'src/core/entity/product.entity';
import { DistrictEntity } from 'src/core/entity/district.entity';
import { OrderBotUpdate } from './order-bot.update';
import { TelegrafModule } from 'nestjs-telegraf';
import config from 'src/config';
import { OrderBotService } from './order-bot.service';
import { AiOrderService } from './ai-order.service';
import { BotNotifyService } from './bot-notify.service';
import { BotBroadcastController } from './bot-broadcast.controller';
import { ClaudeService } from 'src/infrastructure/ai/claude.service';
import { session } from 'telegraf';
import { MySession } from './session.interface';
import { Token } from 'src/infrastructure/lib/token-generator/token';
import { BcryptEncryption } from 'src/infrastructure/lib/bcrypt';
import { MyLogger } from 'src/logger/logger.service';
import { OrderModule } from 'src/api/order/order.module';
import { AiBalanceModule } from 'src/api/ai-balance/ai-balance.module';
import { AiUsageModule } from 'src/api/ai-usage/ai-usage.module';
import { ExtraCostModule } from 'src/api/extra-cost/extra-cost.module';

@Module({
  imports: [
    TelegrafModule.forRootAsync({
      botName: config.ORDER_BOT_NAME,
      useFactory: () => ({
        token: config.ORDER_BOT_TOKEN,
        include: [OrderBotModule],
        /**
         * ⚠️ HAR DOIM `false`: nestjs-telegraf botni O'ZI ishga tushirmaydi.
         * Pollingni `TelegramBotsService` (src/api/bots/bot-settings)
         * boshqaradi — token bazadan (superadmin almashtirgan) yoki env'dan
         * olinadi, bot redeploysiz to'xtatiladi va qayta yoqiladi.
         * `BOTS_ENABLED=false` (lokal) bo'lsa servis ham ishga tushirmaydi;
         * chiquvchi tomon `muteBotOutbound` bilan yopiladi
         * (src/common/utils/bot-mute.util.ts).
         */
        launchOptions: false,
        options: {
          handlerTimeout: 90_000,
          telegram: {
            apiRoot: 'https://api.telegram.org',
            agent: undefined,
            timeoutMs: 30_000,
          },
        },
        middlewares: [
          session({
            defaultSession: (): MySession => ({
              step: 'initial',
              waitingForPhone: false,
            }),
          }),
        ],
      }),
    }),
    TypeOrmModule.forFeature([
      UserEntity,
      TelegramEntity,
      OrderEntity,
      OrderItemEntity,
      ProductEntity,
      DistrictEntity,
    ]),
    // AiOrderService.commit() -> OrderService.createOrderByBot; OrderModule ham
    // OrderBotModule'ni import qiladi, shuning uchun forwardRef bilan sikl yopiladi.
    forwardRef(() => OrderModule),
    // AI-balans (charge/state) botda ishlatiladi; ai-balance esa topup'да
    // BotNotifyService'ni chaqiradi — sikl forwardRef bilan yopiladi.
    forwardRef(() => AiBalanceModule),
    // Order-AI real xarajatini (ai_usage_log) yozish uchun.
    AiUsageModule,
    // Qo'shimcha xarajat qarori Telegram tugmalari orqali ham qabul qilinadi
    // (`OrderBotUpdate.handleExtraCostCallback`). `ExtraCostModule` ham
    // bu modulni import qiladi — sikl forwardRef bilan yopiladi.
    forwardRef(() => ExtraCostModule),
  ],
  controllers: [BotBroadcastController],
  providers: [
    OrderBotUpdate,
    OrderBotService,
    AiOrderService,
    BotNotifyService,
    ClaudeService,
    Token,
    BcryptEncryption,
    MyLogger,
  ],
  // AiOrderService — platforma (OrderController); BotNotifyService — ai-balance topup.
  exports: [AiOrderService, BotNotifyService],
})
export class OrderBotModule {}
