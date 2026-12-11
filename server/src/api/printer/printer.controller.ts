import { Controller, Post, Body, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrinterService } from './printer.service';
import { CreatePrinterDto } from './dto/create-printer.dto';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { Roles } from 'src/common/enums';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { BRAND_NAME } from 'src/config/brand';

@ApiTags('Printer')
@ApiBearerAuth()
@UseGuards(JwtGuard, RolesGuard)
@AcceptRoles(
  Roles.ADMIN,
  Roles.SUPERADMIN,
  Roles.REGISTRATOR,
  Roles.MARKET,
  Roles.OPERATOR,
)
@Controller('printer')
export class PrinterController {
  constructor(private readonly printerService: PrinterService) {}

  @Post('print')
  async printLabel(
    @Body() printOrderDto: CreatePrinterDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return await this.printerService.generateReceiptHtml(printOrderDto, user);
  }

  @Post('receipt')
  async getReceipt(
    @Body() printOrderDto: CreatePrinterDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return await this.printerService.generateReceiptHtml(printOrderDto, user);
  }

  @Post('thermal-pdf')
  async getThermalPdf(
    @Body() printOrderDto: CreatePrinterDto,
    @Res() res: Response,
    @CurrentUser() user: JwtPayload,
  ) {
    const pdfBuffer = await this.printerService.generateThermalReceiptPdf(
      printOrderDto,
      user,
    );
    res.set({
      'Content-Type': 'application/pdf',
      // Fayl nomi brend bo'yicha (avval BeePost'da ham `rizo-chek-…` edi).
      'Content-Disposition': `inline; filename="${BRAND_NAME.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'chek'}-chek-${Date.now()}.pdf"`,
      'Content-Length': pdfBuffer.length,
    });
    res.end(pdfBuffer);
  }
}
