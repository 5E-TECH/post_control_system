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
  Header,
  Inject,
  forwardRef,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { ClaudeImageInput } from 'src/infrastructure/ai/claude.service';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { OrderService } from './order.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles } from 'src/common/enums';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { OrdersArrayDto } from './dto/orders-array.dto';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { SellCancelOrderDto } from './dto/sellCancel-order.dto';
import { PartlySoldDto } from './dto/partly-sold.dto';
import { OrderDto } from './dto/orderId.dto';
import { CreateOrderByBotDto } from './dto/create-order-bot.dto';
import { UpdateOrderAddressDto } from './dto/update-order-address.dto';
import { ReceiveExternalOrdersDto } from './dto/receive-external-orders.dto';
import { RollbackOrderDto } from './dto/rollback-order.dto';
import { BulkOrderActionDto } from './dto/bulk-order-action.dto';
import {
  AiCreateOrderDto,
  AiParseOrderDto,
  AiConfirmOrdersDto,
} from './dto/ai-create-order.dto';
import { AiOrderService } from '../bots/order_create-bot/ai-order.service';

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('order')
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    @Inject(forwardRef(() => AiOrderService))
    private readonly aiOrderService: AiOrderService,
  ) {}

  @ApiOperation({ summary: 'Create order' })
  @ApiResponse({ status: 201, description: 'Order created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBody({ type: CreateOrderDto })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Post()
  createOrder(
    @Body() creteOrderDto: CreateOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orderService.createOrder(creteOrderDto, user);
  }

  @ApiOperation({ summary: 'AI orqali buyurtma yaratish (erkin matndan)' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Post('ai-create')
  aiCreate(@Body() dto: AiCreateOrderDto, @CurrentUser() user: JwtPayload) {
    return this.aiOrderService.createForPlatform(dto.text, user, dto.market_id);
  }

  @ApiOperation({ summary: 'Joriy foydalanuvchi uchun AI mavjudmi' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Get('ai-availability')
  aiAvailability(@CurrentUser() user: JwtPayload) {
    return this.aiOrderService.aiAvailabilityForUser(user);
  }

  @ApiOperation({ summary: 'AI karta uchun barcha viloyat + tuman/shaharlar' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Get('ai-geo')
  aiGeo() {
    return this.aiOrderService.getGeo();
  }

  @ApiOperation({ summary: "AI karta uchun market mahsulotlari ro'yxati" })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Get('ai-products')
  aiProducts(
    @Query('market_id') marketId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiOrderService.getMarketProducts(user, marketId);
  }

  @ApiOperation({
    summary: 'AI matnni tahlil qilish (bir/bir nechta buyurtma)',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Post('ai-parse')
  aiParse(@Body() dto: AiParseOrderDto, @CurrentUser() user: JwtPayload) {
    const text = (dto.text || '').trim();
    const images = (dto.images || []).map((img) => ({
      mediaType: img.media_type as ClaudeImageInput['mediaType'],
      dataBase64: img.data_base64,
    }));
    if (!text && !images.length) {
      throw new BadRequestException('Matn yoki rasm yuboring');
    }
    return this.aiOrderService.parseForUser(
      text,
      user,
      dto.market_id,
      images.length ? images : undefined,
    );
  }

  @ApiOperation({ summary: 'Tasdiqlangan AI buyurtmalarni yaratish' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Post('ai-create-confirmed')
  aiCreateConfirmed(
    @Body() dto: AiConfirmOrdersDto,
    @CurrentUser() user: JwtPayload,
  ) {
    // Platforma (web) manbasi → to'g'ridan NEW, guruhga yuborilmaydi.
    return this.aiOrderService.createConfirmedOrders(
      dto.orders,
      user,
      dto.market_id,
      'platform',
    );
  }

  @ApiOperation({ summary: 'List orders with filters' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'marketId', required: false })
  @ApiQuery({ name: 'regionId', required: false })
  @ApiQuery({ name: 'courierId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({
    name: 'startDate',
    required: false,
    type: String,
    example: '2025-09-01 yoki 2025-09-01T00:00:00',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    type: String,
    example: '2025-09-01 yoki 2025-09-01T00:00:00',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiResponse({ status: 200, description: 'Orders list' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.COURIER,
    Roles.LOGIST,
  )
  @Get()
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query('status') status?: string | string[],
    @Query('marketId') marketId?: string,
    @Query('regionId') regionId?: string,
    @Query('courierId') courierId?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('fetchAll') fetchAll?: string,
  ) {
    return this.orderService.allOrders({
      status,
      marketId,
      regionId,
      /**
       * ⚠️ Kuryer faqat O'Z pochtalaridagi buyurtmalarni oladi.
       * Avval `courierId` ixtiyoriy edi va kuryer `fetchAll=true` bilan
       * butun platformadagi buyurtmalarni (mijoz ismi, telefoni, manzili)
       * bitta so'rovda yuklab olardi (audit orders-1).
       */
      courierId: user?.role === Roles.COURIER ? user.id : courierId,
      search,
      startDate,
      endDate,
      page,
      limit,
      fetchAll,
    });
  }

  @ApiOperation({ summary: 'Markets with new orders' })
  @ApiResponse({ status: 200, description: 'List of markets with new orders' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR, Roles.LOGIST)
  @Get('markets/new-orders')
  haveNewOrdersMarket(@Query('search') search?: string) {
    return this.orderService.haveNewOrderMarkets(search);
  }

  @ApiOperation({ summary: 'My new orders (market)' })
  @ApiResponse({
    status: 200,
    description: 'List of new orders for current market',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET, Roles.OPERATOR)
  @Get('market/my-new-orders')
  myNewOrders(
    @CurrentUser() user: JwtPayload,
    @Query('search') search?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
  ) {
    return this.orderService.myNewOrders(user, search, page, limit);
  }

  @ApiOperation({ summary: 'New orders by market id' })
  @ApiParam({ name: 'id', description: 'Market ID' })
  @ApiResponse({ status: 200, description: 'New orders for the market' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.LOGIST,
    Roles.OPERATOR,
  )
  @Get('market/:id')
  newOrdersByMarketId(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Query('search') search?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
  ) {
    return this.orderService.newOrdersByMarketId(
      id,
      search,
      page,
      limit,
      user,
    );
  }

  // Almashtirish pickeri uchun — MUHIM: bu STATIC route '@Get(:id)' dan OLDIN
  // turishi shart, aks holda ':id' uni yutib yuboradi.
  @ApiOperation({
    summary: "Almashtirish uchun almashtirib bo'ladigan buyurtmalar",
    description:
      "q berilsa market bo'ylab telefon/ism/raqam bo'yicha qidiradi (boshqa " +
      "mijoz ham); aks holda customer_id bo'yicha shu mijoz buyurtmalari.",
  })
  @ApiQuery({ name: 'market_id', required: false })
  @ApiQuery({ name: 'customer_id', required: false })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Get('replaceable')
  getReplaceableOrders(
    @CurrentUser() user: JwtPayload,
    @Query('market_id') market_id?: string,
    @Query('customer_id') customer_id?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: number,
  ) {
    return this.orderService.getReplaceableOrders(user, {
      market_id,
      customer_id,
      q,
      limit,
    });
  }

  @ApiOperation({ summary: 'Get order by id' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiResponse({ status: 200, description: 'Order data' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.COURIER,
    Roles.MARKET,
    Roles.REGISTRATOR,
    Roles.LOGIST,
    Roles.OPERATOR,
  )
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.orderService.findOne(id, user);
  }

  @ApiOperation({ summary: 'Get order by QR code' })
  @ApiParam({ name: 'id', description: 'Order TOKEN' })
  @ApiResponse({ status: 200, description: 'Order data' })
  /**
   * ⚠️ HIMOYA QAYTARILDI (2026-12-03 audit, security-7). Guard 2025-10 da
   * kommentga olingan edi va global guard yo'q — manzil TOKENSIZ va
   * cheklovsiz ochiq edi. Posilka yorlig'idagi QR'ni ko'rgan har kim
   * mijozning ismi, telefoni, manzili va maxfiy tariflarini olardi.
   * Saytdagi ikkala chaqiruvchi (skan sahifasi `Auth` ichida) token yuboradi.
   */
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.COURIER,
    Roles.MARKET,
    Roles.REGISTRATOR,
    Roles.LOGIST,
    Roles.OPERATOR,
  )
  @Get('qr-code/:token')
  findByQR(@Param('token') token: string, @CurrentUser() user: JwtPayload) {
    return this.orderService.findByQrCode(token, user);
  }

  // Get my orders Market yoki Kurier uchun

  @ApiOperation({ summary: 'Edit order by id' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiBody({ type: UpdateOrderDto })
  @ApiResponse({ status: 200, description: 'Order updated' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Patch(':id')
  editOrder(
    @Param('id') id: string,
    @Body() updateOrderDto: UpdateOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orderService.updateOrder(id, updateOrderDto, user);
  }

  @ApiOperation({ summary: 'Update order delivery address' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiBody({ type: UpdateOrderAddressDto })
  @ApiResponse({ status: 200, description: 'Order address updated' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN, Roles.REGISTRATOR)
  @Patch(':id/address')
  updateOrderAddress(
    @Param('id') id: string,
    @Body() updateOrderAddressDto: UpdateOrderAddressDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orderService.updateOrderAddress(
      id,
      updateOrderAddressDto,
      user,
    );
  }

  @ApiOperation({ summary: 'Receive new orders' })
  @ApiBody({ type: OrdersArrayDto })
  @ApiQuery({ name: 'search', required: false })
  @ApiResponse({ status: 200, description: 'Orders received' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('receive')
  receiveNewOrders(
    @CurrentUser() user: JwtPayload,
    @Body() ordersArray: OrdersArrayDto,
    @Query('search') search?: string,
  ) {
    return this.orderService.receiveNewOrders(ordersArray, search, user);
  }

  @ApiOperation({ summary: 'Check if external order is duplicate' })
  @ApiResponse({ status: 200, description: 'Duplicate check result' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('check-duplicate')
  checkDuplicateOrder(
    @Body() dto: { phone: string; qr_code: string; integration_id: string },
  ) {
    return this.orderService.checkDuplicateOrder(dto);
  }

  @ApiOperation({ summary: 'Receive external orders (from Adosh, etc.)' })
  @ApiBody({ type: ReceiveExternalOrdersDto })
  @ApiResponse({
    status: 201,
    description: 'External orders received and created',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('receive/external')
  receiveExternalOrders(
    @Body() dto: ReceiveExternalOrdersDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orderService.receiveExternalOrders(dto, user);
  }

  @ApiOperation({ summary: 'Receive new order by scaner' })
  @ApiResponse({ status: 200, description: 'Orders received' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('receive/:id')
  receiveOrderWithScaner(
    @Param('id') id: string,
    @Body() orderDto: OrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orderService.receiveWithScaner(id, orderDto, user);
  }

  @ApiOperation({
    summary: 'All orders for market with search/filter/pagination',
  })
  @ApiResponse({ status: 200, description: 'All orders for current market' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET, Roles.OPERATOR)
  @Get('market/all/my-orders')
  allMarketsOrders(
    @CurrentUser() user: JwtPayload,
    @Query()
    query: {
      page?: number;
      limit?: number;
      search?: string;
      regionId?: string;
      status?: string | string[];
      startDate?: string;
      endDate?: string;
      fetchAll?: string | boolean;
    },
  ) {
    return this.orderService.allMarketsOrders(user, query);
  }

  @ApiOperation({ summary: "Courier's orders" })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiResponse({ status: 200, description: "Courier's orders list" })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Get('courier/orders')
  getCouriersOrders(
    @CurrentUser() user: JwtPayload,
    @Query('status') status: string | string[],
    @Query('search') search: string,
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('fetchAll') fetchAll: string,
    @Query('district_id') district_id: string,
    @Query('marketId') marketId: string,
    @Query('where_deliver') where_deliver: string,
  ) {
    return this.orderService.allCouriersOrders(user, {
      status,
      search,
      page,
      limit,
      startDate,
      endDate,
      fetchAll,
      district_id,
      marketId,
      where_deliver,
    });
  }

  @ApiOperation({ summary: 'Kuryer buyurtmalari tab sonlari (badge)' })
  @ApiResponse({ status: 200, description: 'waiting / all / cancelled counts' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Get('courier/orders/counts')
  getCourierOrdersCounts(@CurrentUser() user: JwtPayload) {
    return this.orderService.allCouriersOrdersCounts(user);
  }

  @ApiOperation({ summary: 'Sell order' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiBody({ type: SellCancelOrderDto })
  @ApiResponse({ status: 200, description: 'Order sold' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Post('sell/:id')
  sellOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() sellDto: SellCancelOrderDto,
  ) {
    return this.orderService.sellOrder(user, id, sellDto);
  }

  @ApiOperation({ summary: 'Cancel order' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiBody({ type: SellCancelOrderDto })
  @ApiResponse({ status: 200, description: 'Order canceled' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Post('cancel/:id')
  cancelOrder(
    @CurrentUser() currentUser: JwtPayload,
    @Param('id') id: string,
    @Body() cancelDto: SellCancelOrderDto,
  ) {
    return this.orderService.cancelOrder(currentUser, id, cancelDto);
  }

  // ==================== BULK OPERATIONS (KURIER UCHUN) ====================

  @ApiOperation({
    summary: 'Bulk sell — bir nechta buyurtmani bir martada sotildi qilish',
    description:
      'Kurier ofisda kompyuter orqali bir nechta orderni bir martada sotildi qiladi. ' +
      "Telegram xabari yuborilmaydi. Extra_cost yo'q (kerak bo'lsa single sell ishlatiladi).",
  })
  @ApiBody({ type: BulkOrderActionDto })
  @ApiResponse({
    status: 200,
    description:
      "Bulk natija — har order uchun muvaffaqiyatli/xato. Qisman muvaffaqiyat ham bo'lishi mumkin.",
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Post('bulk/sell')
  bulkSellOrders(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkOrderActionDto,
  ) {
    return this.orderService.bulkSellOrders(user, dto);
  }

  @ApiOperation({
    summary: 'Bulk cancel — bir nechta buyurtmani bir martada bekor qilish',
    description:
      'Skanerlangan orderlarni bir vaqtda bekor qiladi. Telegram xabari yuborilmaydi.',
  })
  @ApiBody({ type: BulkOrderActionDto })
  @ApiResponse({
    status: 200,
    description: 'Bulk natija — muvaffaqiyatli/xato',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Post('bulk/cancel')
  bulkCancelOrders(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkOrderActionDto,
  ) {
    return this.orderService.bulkCancelOrders(user, dto);
  }

  // ============== ALMASHTIRISH (kafolat-swap) QAYTISHLARI ==============

  @ApiOperation({
    summary: "Almashtirish qaytishlari ro'yxati",
    description:
      "Eski (almashtirilayotgan) mahsulotlar ro'yxati. state: pending|collected|returned",
  })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Get('replacement/returns')
  getReplacementReturns(
    @CurrentUser() user: JwtPayload,
    @Query('state') state?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    return this.orderService.getReplacementReturns(user, {
      state,
      page,
      limit,
      search,
    });
  }

  @ApiOperation({
    summary: 'Almashtirish: eski mahsulot marketga topshirildi (OLD_RETURNED)',
  })
  @ApiParam({
    name: 'id',
    description: 'Eski (almashtirilayotgan) buyurtma ID',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('replacement/:id/returned')
  confirmOldReturned(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.orderService.confirmOldReturned(user, id);
  }

  @ApiOperation({
    summary: 'Skan paytida tezkor tekshirish — QR token orqali order topish',
    description:
      'Kurier orderni skan qilganda darhol tekshiradi: tegishlimi, WAITING holatdami.',
  })
  @ApiParam({ name: 'token', description: 'QR code token' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Get('by-token/courier/:token')
  findByQrTokenForCourier(
    @CurrentUser() user: JwtPayload,
    @Param('token') token: string,
  ) {
    return this.orderService.findByQrTokenForCourier(token, user);
  }

  @ApiOperation({ summary: 'Rollback order' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiBody({ type: RollbackOrderDto })
  @ApiResponse({ status: 200, description: 'Order rolled back' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER, Roles.SUPERADMIN)
  @Post('rollback/:id')
  rollbackOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: RollbackOrderDto,
  ) {
    return this.orderService.rollbackOrderToWaiting(user, id, dto);
  }

  @ApiOperation({ summary: 'Partly sell order' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiBody({ type: PartlySoldDto })
  @ApiResponse({ status: 200, description: 'Order partly sold' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Post('partly-sell/:id')
  partlySell(
    @CurrentUser() currentUser: JwtPayload,
    @Param('id') id: string,
    @Body() partlySellDto: PartlySoldDto,
  ) {
    return this.orderService.partlySold(currentUser, id, partlySellDto);
  }

  @ApiOperation({ summary: 'Delete order' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiResponse({ status: 200, description: 'Order deleted' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Delete(':id')
  delete(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.orderService.remove(id, user);
  }

  @ApiOperation({ summary: 'Create order by telegram bot' })
  @ApiBody({ type: CreateOrderByBotDto })
  @ApiResponse({ status: 201, description: 'Order created by bot' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.OPERATOR, Roles.MARKET)
  @Post('telegram/bot/create')
  botOrderCreate(
    @Body() body: CreateOrderByBotDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.orderService.createOrderByBot(body, user);
  }

  @ApiOperation({ summary: 'Export orders to Excel (streaming)' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'marketId', required: false })
  @ApiQuery({ name: 'regionId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiResponse({ status: 200, description: 'Excel file stream' })
  @Header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN, Roles.REGISTRATOR)
  @Get('export/excel')
  async exportOrdersToExcel(
    @Res() res: Response,
    @Query('status') status?: string | string[],
    @Query('marketId') marketId?: string,
    @Query('regionId') regionId?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.orderService.exportOrdersToExcel(res, {
      status,
      marketId,
      regionId,
      search,
      startDate,
      endDate,
    });
  }
}
