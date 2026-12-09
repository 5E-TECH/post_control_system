import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';
import { CashBoxService } from './cash-box.service';
import { SpendCashBoxDto, UpdateCashBoxDto } from './dto/update-cash-box.dto';
import { SalaryDto } from './dto/salary.dto';
import { PayInvestorDto } from './dto/pay-investor.dto';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import {
  Cashbox_type,
  FinancialSource_type,
  Operation_type,
  Roles,
  Source_type,
} from 'src/common/enums';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { CreatePaymentsFromCourierDto } from './dto/payments-from-courier.dto';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { PaymentsToMarketDto } from './dto/payment-to-market.dto';
import {
  CreateCardDto,
  RenameCardDto,
  SetCardActiveDto,
  TransferCardDto,
  ConvertCardDto,
} from './dto/card.dto';

@ApiTags('Cash Box')
@ApiBearerAuth()
@Controller('cashbox')
export class CasheBoxController {
  constructor(private readonly cashBoxService: CashBoxService) {}

  @ApiOperation({ summary: 'Get main cashbox summary' })
  @ApiResponse({ status: 200, description: 'Main cashbox info' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('main')
  getMainCashbox(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.cashBoxService.getMainCashbox({ fromDate, toDate });
  }

  @ApiOperation({ summary: 'Export main cashbox to Excel' })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD)',
  })
  @ApiResponse({
    status: 200,
    description: 'Excel file downloaded',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('main/export')
  async exportMainCashbox(
    @Res() res: Response,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const buffer = await this.cashBoxService.exportMainCashboxToExcel({
      fromDate,
      toDate,
      allHistory: !fromDate && !toDate,
    });

    const filename = `cashbox-${fromDate || 'umumiy'}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    res.send(buffer);
  }

  @ApiOperation({ summary: 'Get cashbox by user ID' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD)',
  })
  @ApiResponse({ status: 200, description: 'Cashbox info for user' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('user/:id')
  cashboxByUserId(
    @Param('id') id: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('sourceTypes') sourceTypes?: string,
  ) {
    return this.cashBoxService.getCashboxByUserId(id, {
      fromDate,
      toDate,
      sourceTypes,
    });
  }

  @ApiOperation({
    summary: 'Export a courier/market cashbox history to Excel',
  })
  @ApiParam({ name: 'id', description: 'Courier/Market user ID' })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD). Bo‘sh bo‘lsa — butun tarix',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD). Bo‘sh bo‘lsa — butun tarix',
  })
  @ApiQuery({
    name: 'sourceTypes',
    required: false,
    type: String,
    description:
      "Vergul bilan ajratilgan source_type lar (masalan oldi-berdi uchun: courier_payment,market_payment)",
  })
  @ApiResponse({
    status: 200,
    description: 'Excel file downloaded',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('user/:id/export')
  async exportUserCashbox(
    @Res() res: Response,
    @Param('id') id: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('sourceTypes') sourceTypes?: string,
  ) {
    const { buffer, fileName } =
      await this.cashBoxService.exportUserCashboxToExcel(id, {
        fromDate,
        toDate,
        sourceTypes,
        allHistory: !fromDate && !toDate,
      });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=${encodeURIComponent(fileName)}`,
    );
    res.send(buffer);
  }

  @ApiOperation({ summary: 'Get my cashbox (courier/market)' })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD)',
  })
  @ApiResponse({ status: 200, description: 'Own cashbox info' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER, Roles.MARKET)
  @Get('my-cashbox')
  myCashbox(
    @CurrentUser() user: JwtPayload,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('sourceTypes') sourceTypes?: string,
  ) {
    return this.cashBoxService.myCashbox(user, {
      fromDate,
      toDate,
      sourceTypes,
    });
  }

  @ApiOperation({ summary: 'Accept payment from courier' })
  @ApiBody({ type: CreatePaymentsFromCourierDto })
  @ApiResponse({ status: 201, description: 'Payment from courier recorded' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('payment/courier')
  paymentFromCourier(
    @CurrentUser() user: JwtPayload,
    @Body() paymentFromCourierDto: CreatePaymentsFromCourierDto,
  ) {
    return this.cashBoxService.paymentsFromCourier(user, paymentFromCourierDto);
  }

  @ApiOperation({ summary: 'Payment to market' })
  @ApiBody({ type: PaymentsToMarketDto })
  @ApiResponse({ status: 201, description: 'Payment to market recorded' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('payment/market')
  paymentToMarket(
    @CurrentUser() user: JwtPayload,
    @Body() paymentToMarketDto: PaymentsToMarketDto,
  ) {
    return this.cashBoxService.paymentsToMarket(user, paymentToMarketDto);
  }

  @ApiOperation({ summary: 'Get all cashboxes total info' })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number (default: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Items per page (default: 20)',
  })
  @ApiResponse({
    status: 200,
    description: 'Totals and aggregates with pagination',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN)
  @Get('all-info')
  allCashboxesInfo(
    @Query('operationType') operationType?: Operation_type,
    @Query('sourceType') sourceType?: Source_type,
    @Query('createdBy') createdBy?: string,
    @Query('cashboxType') cashboxType?: Cashbox_type,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.cashBoxService.allCashboxesTotal({
      operationType,
      sourceType,
      createdBy,
      cashboxType,
      fromDate,
      toDate,
      page,
      limit,
    });
  }

  @ApiOperation({ summary: 'Get financial balance' })
  @ApiResponse({ status: 200, description: 'Financial balance info' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('financial-balanse')
  finacialBalance() {
    return this.cashBoxService.financialBalance();
  }

  @ApiOperation({
    summary: 'Get financial balance history (only balance-affecting events)',
  })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'sourceType',
    required: false,
    enum: FinancialSource_type,
    description: 'Filter by source type',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number (default: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Items per page (default: 20)',
  })
  @ApiQuery({
    name: 'expenseCategoryId',
    required: false,
    type: String,
    description:
      'Qo‘lda chiqim kategoriyasi: uuid yoki `none` (kategoriyasiz). Faqat FEATURE_EXPENSE_CATEGORIES yoqiq serverda.',
  })
  @ApiResponse({ status: 200, description: 'Financial balance history' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('financial-balanse/history')
  financialBalanceHistory(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('sourceType') sourceType?: FinancialSource_type,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('expenseCategoryId') expenseCategoryId?: string,
  ) {
    return this.cashBoxService.financialBalanceHistory({
      fromDate,
      toDate,
      sourceType,
      expenseCategoryId,
      page,
      limit,
    });
  }

  @ApiOperation({
    summary: 'Get financial balance analytics and impact analysis',
  })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Analytics: top sources, users, transactions affecting balance',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('financial-balanse/analytics')
  financialBalanceAnalytics(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.cashBoxService.financialBalanceAnalytics({ fromDate, toDate });
  }

  @ApiOperation({
    summary: 'Paginated top-impact transactions by absolute amount',
  })
  @ApiQuery({ name: 'fromDate', required: false, type: String })
  @ApiQuery({ name: 'toDate', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('financial-balanse/top-impacts')
  financialBalanceTopImpacts(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.cashBoxService.financialBalanceTopImpacts({
      fromDate,
      toDate,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @ApiOperation({ summary: 'Spend money' })
  @ApiResponse({ status: 200, description: 'Spend money' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Patch('spend')
  spendMoney(
    @CurrentUser() user: JwtPayload,
    @Body() updateCashboxDto: SpendCashBoxDto,
  ) {
    return this.cashBoxService.spendMoney(user, updateCashboxDto);
  }

  @ApiOperation({ summary: 'Fill cahshbox' })
  @ApiResponse({ status: 200, description: 'Fill cashbox' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Patch('fill')
  fillCashbox(
    @CurrentUser() user: JwtPayload,
    @Body() updateCashboxDto: UpdateCashBoxDto,
  ) {
    return this.cashBoxService.fillTheCashbox(user, updateCashboxDto);
  }

  // ==================== SALARY ENDPOINT ====================

  @ApiOperation({ summary: 'Pay salary to staff' })
  @ApiBody({ type: SalaryDto })
  @ApiResponse({ status: 200, description: 'Salary paid successfully' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('salary')
  paySalary(@CurrentUser() user: JwtPayload, @Body() salaryDto: SalaryDto) {
    return this.cashBoxService.paySalary(user, salaryDto);
  }

  @ApiOperation({ summary: 'Kassadan investorga foyda taqsimoti to\'lash' })
  @ApiBody({ type: PayInvestorDto })
  @ApiResponse({ status: 200, description: 'Investor payout paid' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('pay-investor')
  payInvestor(@CurrentUser() user: JwtPayload, @Body() dto: PayInvestorDto) {
    return this.cashBoxService.payInvestor(user, dto);
  }

  @ApiOperation({ summary: 'Get my own salary payment history' })
  @ApiQuery({ name: 'fromDate', required: false, type: String })
  @ApiQuery({ name: 'toDate', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Own salary payment history' })
  @UseGuards(JwtGuard)
  @Get('salary/my-history')
  mySalaryHistory(
    @CurrentUser() user: JwtPayload,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.cashBoxService.salaryHistory(user.id, {
      fromDate,
      toDate,
      page,
      limit,
    });
  }

  @ApiOperation({ summary: 'Get salary payment history of a staff member' })
  @ApiParam({ name: 'userId', description: 'Staff user ID' })
  @ApiQuery({ name: 'fromDate', required: false, type: String })
  @ApiQuery({ name: 'toDate', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Salary payment history' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('salary/history/:userId')
  salaryHistory(
    @Param('userId') userId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.cashBoxService.salaryHistory(userId, {
      fromDate,
      toDate,
      page,
      limit,
    });
  }

  // ==================== VIRTUAL KARTA ENDPOINTLARI ====================

  @ApiOperation({ summary: 'List virtual cards of the main cashbox' })
  @ApiQuery({
    name: 'includeInactive',
    required: false,
    type: Boolean,
    description: 'Arxivlangan kartalarni ham qaytarish',
  })
  @ApiResponse({ status: 200, description: 'Virtual cards with balances' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('cards')
  listCards(@Query('includeInactive') includeInactive?: string) {
    return this.cashBoxService.listCards(includeInactive === 'true');
  }

  @ApiOperation({ summary: 'Card internal movements (transfer/convert) history' })
  @ApiQuery({ name: 'cardId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Card movements' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('cards/movements')
  cardMovements(
    @Query('cardId') cardId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.cashBoxService.listCardMovements({ cardId, page, limit });
  }

  @ApiOperation({ summary: 'Full per-card ledger (statement) with running balance' })
  @ApiParam({ name: 'id', description: 'Card ID' })
  @ApiQuery({ name: 'fromDate', required: false, type: String })
  @ApiQuery({ name: 'toDate', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Card ledger with summary' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('cards/:id/ledger')
  cardLedger(
    @Param('id') id: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.cashBoxService.getCardLedger(id, {
      fromDate,
      toDate,
      page,
      limit,
    });
  }

  @ApiOperation({ summary: 'Export a single card ledger (statement) to Excel' })
  @ApiParam({ name: 'id', description: 'Card ID' })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Start date (YYYY-MM-DD). Bo‘sh bo‘lsa — butun tarix',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'End date (YYYY-MM-DD). Bo‘sh bo‘lsa — butun tarix',
  })
  @ApiResponse({
    status: 200,
    description: 'Excel file downloaded',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('cards/:id/ledger/export')
  async exportCardLedger(
    @Res() res: Response,
    @Param('id') id: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const { buffer, fileName } =
      await this.cashBoxService.exportCardLedgerToExcel(id, {
        fromDate,
        toDate,
        allHistory: !fromDate || !toDate,
      });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=${encodeURIComponent(fileName)}`,
    );
    res.send(buffer);
  }

  @ApiOperation({ summary: 'Create a new virtual card' })
  @ApiBody({ type: CreateCardDto })
  @ApiResponse({ status: 201, description: 'Card created' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('cards')
  createCard(
    @CurrentUser() user: JwtPayload,
    @Body() createCardDto: CreateCardDto,
  ) {
    return this.cashBoxService.createCard(user, createCardDto);
  }

  @ApiOperation({ summary: 'Transfer money between two cards' })
  @ApiBody({ type: TransferCardDto })
  @ApiResponse({ status: 201, description: 'Transfer done' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('cards/transfer')
  transferCards(
    @CurrentUser() user: JwtPayload,
    @Body() transferCardDto: TransferCardDto,
  ) {
    return this.cashBoxService.transferBetweenCards(user, transferCardDto);
  }

  @ApiOperation({ summary: 'Convert between card and cash' })
  @ApiBody({ type: ConvertCardDto })
  @ApiResponse({ status: 201, description: 'Conversion done' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('cards/convert')
  convertCard(
    @CurrentUser() user: JwtPayload,
    @Body() convertCardDto: ConvertCardDto,
  ) {
    return this.cashBoxService.convertCard(user, convertCardDto);
  }

  @ApiOperation({ summary: 'Rename a virtual card (not the default card)' })
  @ApiParam({ name: 'id', description: 'Card ID' })
  @ApiBody({ type: RenameCardDto })
  @ApiResponse({ status: 200, description: 'Card renamed' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Patch('cards/:id')
  renameCard(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() renameCardDto: RenameCardDto,
  ) {
    return this.cashBoxService.renameCard(user, id, renameCardDto);
  }

  @ApiOperation({ summary: 'Activate / deactivate (archive) a virtual card' })
  @ApiParam({ name: 'id', description: 'Card ID' })
  @ApiBody({ type: SetCardActiveDto })
  @ApiResponse({ status: 200, description: 'Card status changed' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Patch('cards/:id/status')
  setCardActive(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: SetCardActiveDto,
  ) {
    return this.cashBoxService.setCardActive(user, id, dto.is_active);
  }

  // ==================== SHIFT (SMENA) ENDPOINTS ====================

  @ApiOperation({ summary: 'Get current open shift' })
  @ApiResponse({ status: 200, description: 'Current shift info' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('shift/current')
  getCurrentShift() {
    return this.cashBoxService.getCurrentShift();
  }

  @ApiOperation({ summary: 'Open a new shift' })
  @ApiResponse({ status: 201, description: 'Shift opened' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('shift/open')
  openShift(@CurrentUser() user: JwtPayload) {
    return this.cashBoxService.openShift(user);
  }

  @ApiOperation({ summary: 'Close current shift' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        comment: { type: 'string', description: 'Optional comment for shift' },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Shift closed with report data' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('shift/close')
  closeShift(
    @CurrentUser() user: JwtPayload,
    @Body('comment') comment?: string,
  ) {
    return this.cashBoxService.closeShift(user, comment);
  }

  @ApiOperation({ summary: 'Export shift report to Excel' })
  @ApiQuery({
    name: 'shiftId',
    required: false,
    type: String,
    description: 'Shift ID (defaults to last closed shift)',
  })
  @ApiResponse({
    status: 200,
    description: 'Excel file downloaded',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('shift/export')
  async exportShift(@Res() res: Response, @Query('shiftId') shiftId?: string) {
    const buffer = await this.cashBoxService.exportShiftToExcel(shiftId);

    const filename = `smena-hisobot-${new Date().toISOString().split('T')[0]}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    res.send(buffer);
  }

  @ApiOperation({ summary: 'Get shift history' })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number (default: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Items per page (default: 10)',
  })
  @ApiResponse({ status: 200, description: 'List of shifts' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('shift/history')
  getShiftHistory(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.cashBoxService.getShiftHistory({ page, limit });
  }
}
