import { Module } from '@nestjs/common';
import { BotService } from './bot.service';
import { BotUpdate } from './bot.update';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from 'src/core/entity/users.entity';
import { TelegramEntity } from 'src/core/entity/telegram-market.entity';
import { TelegrafModule } from 'nestjs-telegraf';
import config from 'src/config';

@Module({
  imports: [
    TelegrafModule.forRootAsync({
      botName: config.BOT_NAME,
      useFactory: () => ({
        token: config.BOT_TOKEN,
        include: [BotModule],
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
      }),
    }),
    TypeOrmModule.forFeature([UserEntity, TelegramEntity]),
  ],
  providers: [BotService, BotUpdate],
  exports: [BotService],
})
export class BotModule {}
