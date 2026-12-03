import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TelegramBotSettingEntity } from 'src/core/entity/telegram-bot-setting.entity';
import { TelegramBotsService } from './telegram-bots.service';
import { TelegramBotsController } from './telegram-bots.controller';

/**
 * Telegram botlarni platformadan boshqarish (token, yoqish/o'chirish,
 * holat, qayta ishga tushirish).
 *
 * Bot nusxalari `BotModule` / `OrderBotModule` dagi `TelegrafModule` da
 * yaratiladi (global provider) — bu modul ularni `@InjectBot` bilan oladi.
 * `UsersModule` ham shu modulni import qiladi: WebApp `initData` amaldagi
 * token bilan tekshiriladi.
 */
@Module({
  imports: [TypeOrmModule.forFeature([TelegramBotSettingEntity])],
  controllers: [TelegramBotsController],
  providers: [TelegramBotsService],
  exports: [TelegramBotsService],
})
export class TelegramBotsModule {}
