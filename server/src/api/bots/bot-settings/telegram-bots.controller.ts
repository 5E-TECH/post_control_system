import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { Roles } from 'src/common/enums';
import { successRes } from 'src/infrastructure/lib/response';
import { TelegramBotsService } from './telegram-bots.service';
import { UpdateTelegramBotDto } from './dto/update-telegram-bot.dto';

/**
 * «Sozlamalar → Telegram botlar» — FAQAT SUPERADMIN.
 *
 * Token javobda HECH QACHON qaytmaydi: faqat `token_set`, `token_source`
 * va oxirgi 4 belgi. Har o'zgarish va qayta ishga tushirish activity-log'ga
 * yoziladi (token qiymatisiz — `masked_fields`).
 */
@ApiTags('Telegram botlar')
@ApiBearerAuth()
@Controller('telegram-bots')
@UseGuards(JwtGuard, RolesGuard)
@AcceptRoles(Roles.SUPERADMIN)
export class TelegramBotsController {
  constructor(private readonly bots: TelegramBotsService) {}

  @ApiOperation({ summary: 'Botlar holati va sozlamasi (token yashirilgan)' })
  @Get()
  async list() {
    return successRes(await this.bots.list());
  }

  @ApiOperation({ summary: 'Bitta bot holati (notify | order)' })
  @Get(':kind')
  async get(@Param('kind') kind: string) {
    return successRes(await this.bots.get(kind));
  }

  @ApiOperation({
    summary:
      "Tokenni almashtirish va/yoki yoqish-o'chirish. Bo'sh token — eskisi " +
      'saqlanadi. Yangi token saqlashdan oldin getMe bilan tekshiriladi; bot ' +
      'redeploysiz qayta ishga tushadi.',
  })
  @Patch(':kind')
  async update(
    @Param('kind') kind: string,
    @Body() dto: UpdateTelegramBotDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return successRes(await this.bots.update(kind, dto, user));
  }

  @ApiOperation({
    summary: "Qayta ishga tushirish (amaldagi sozlama bilan to'xtatib yoqadi)",
  })
  @Post(':kind/restart')
  @HttpCode(200)
  async restart(@Param('kind') kind: string, @CurrentUser() user: JwtPayload) {
    return successRes(await this.bots.restart(kind, user));
  }

  @ApiOperation({
    summary: "Holatni tekshirish — amaldagi token bilan getMe (pollingga tegmaydi)",
  })
  @Post(':kind/check')
  @HttpCode(200)
  async check(@Param('kind') kind: string) {
    return successRes(await this.bots.check(kind));
  }
}
