import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ExternalIntegrationService } from './external-integration.service';
import { CreateIntegrationDto, UpdateIntegrationDto } from './dto';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { Roles } from 'src/common/enums';
// ⚠️ Integratsiya qaytaradigan HAR BIR javob shu orqali o'tadi — parol va
// kalitlar brauzerga chiqmaydi (audit security-4).
import { publicIntegrationResponse } from './utils/public-integration.util';

@ApiTags('External Integration')
@ApiBearerAuth()
@Controller('external-integration')
@UseGuards(JwtGuard, RolesGuard)
export class ExternalIntegrationController {
  constructor(private readonly service: ExternalIntegrationService) {}

  @Get()
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({ summary: 'Barcha integratsiyalarni olish' })
  findAll() {
    return this.service.findAll().then(publicIntegrationResponse);
  }

  @Get('active')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @ApiOperation({ summary: 'Faqat faol integratsiyalarni olish' })
  findActive() {
    return this.service.findActive().then(publicIntegrationResponse);
  }

  @Get(':id')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({ summary: "ID bo'yicha integratsiyani olish" })
  findOne(@Param('id') id: string) {
    return this.service.findOne(id).then(publicIntegrationResponse);
  }

  @Get('slug/:slug')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({ summary: "Slug bo'yicha integratsiyani olish" })
  findBySlug(@Param('slug') slug: string) {
    return this.service.findBySlug(slug).then(publicIntegrationResponse);
  }

  @Post()
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({ summary: 'Yangi integratsiya yaratish' })
  create(@Body() dto: CreateIntegrationDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user).then(publicIntegrationResponse);
  }

  @Patch(':id')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({ summary: 'Integratsiyani yangilash' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateIntegrationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.service
      .update(id, dto, user)
      .then(publicIntegrationResponse);
  }

  @Delete(':id')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({ summary: "Integratsiyani o'chirish" })
  remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.service.remove(id, user);
  }

  @Post(':id/test')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @ApiOperation({ summary: 'Integratsiya ulanishini tekshirish' })
  testConnection(@Param('id') id: string) {
    return this.service.testConnection(id);
  }

  @Post(':id/reset-synced')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({
    summary:
      'Bitta integratsiya sinxronlangan buyurtmalar sonini 0 ga tushirish',
  })
  resetSyncedOrders(@Param('id') id: string) {
    return this.service.resetSyncedOrders(id);
  }

  @Post('reset-all-synced')
  @AcceptRoles(Roles.SUPERADMIN)
  @ApiOperation({
    summary: 'Barcha integratsiyalarni 0 ga tushirish (faqat superadmin)',
  })
  resetAllSyncedOrders() {
    return this.service.resetAllSyncedOrders();
  }

  @Get('sync/history')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({
    summary: 'Barcha integratsiyalar sinxronlash tarixini olish',
  })
  getSyncHistory(@Query('limit') limit?: number) {
    return this.service.getSyncHistory(undefined, limit || 30);
  }

  @Get(':id/sync/history')
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @ApiOperation({ summary: 'Bitta integratsiya sinxronlash tarixini olish' })
  getIntegrationSyncHistory(
    @Param('id') id: string,
    @Query('limit') limit?: number,
  ) {
    return this.service.getSyncHistory(id, limit || 30);
  }
}
