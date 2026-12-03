import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Bot sozlamasini yangilash. Ikkala maydon ham ixtiyoriy.
 *
 * `token` bo'sh yoki yuborilmagan — eski token SAQLANADI (formada token
 * ko'rinmaydi, shuning uchun bo'sh maydon «o'zgartirmayman» degani).
 * Format va getMe tekshiruvi servisda (`TelegramBotsService.update`).
 */
export class UpdateTelegramBotDto {
  @ApiPropertyOptional({
    description:
      "BotFather bergan yangi token. Bo'sh qoldirilsa eski token saqlanadi. " +
      'Javobda HECH QACHON qaytmaydi.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  token?: string;

  @ApiPropertyOptional({
    description:
      "false — bot xabar qabul qilmaydi va yubormaydi (polling to'xtaydi).",
  })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
