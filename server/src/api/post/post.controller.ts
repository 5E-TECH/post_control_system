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
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { PostService } from './post.service';
import { SendPostDto } from './dto/send-post.dto';
import { ReceivePostDto } from './dto/receive-post.dto';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { OrdersArrayDto } from '../order/dto/orders-array.dto';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { Roles } from 'src/common/enums';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { PostDto } from './dto/postId.dto';

@ApiTags('Posts')
@ApiBearerAuth()
@Controller('post')
export class PostController {
  constructor(private readonly postService: PostService) {}

  @ApiOperation({ summary: 'List all posts (with pagination)' })
  @ApiResponse({ status: 200, description: 'Paginated posts list' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.COURIER,
    Roles.LOGIST,
  )
  @Get()
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 8,
    @Query('region_id') region_id?: string,
    @Query('courier_id') courier_id?: string,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.postService.findAll(Number(page), Number(limit), {
      region_id,
      // ⚠️ Kuryer faqat o'z pochtalarini ko'radi (audit orders-1).
      courier_id: user?.role === Roles.COURIER ? user.id : courier_id,
      status,
      startDate,
      endDate,
    });
  }

  @ApiOperation({ summary: 'List new posts' })
  @ApiResponse({ status: 200, description: 'New posts list' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR, Roles.LOGIST)
  @Get('new')
  newPosts() {
    return this.postService.newPosts();
  }

  @ApiOperation({ summary: 'List rejected posts' })
  @ApiResponse({ status: 200, description: 'Rejected posts list' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR, Roles.LOGIST)
  @Get('rejected')
  rejectedPosts() {
    return this.postService.rejectedPosts();
  }

  @ApiOperation({ summary: 'Courier on-the-road posts' })
  @ApiResponse({ status: 200, description: 'On-the-road posts for courier' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Get('on-the-road')
  onTheRoadPosts(@CurrentUser() user: JwtPayload) {
    return this.postService.onTheRoadPosts(user);
  }

  @ApiOperation({ summary: 'Courier old posts' })
  @ApiResponse({ status: 200, description: 'Old posts for courier' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Get('courier/old-posts')
  courierOldPosts(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 8,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.postService.oldPostsForCourier(
      Number(page),
      Number(limit),
      user!,
      { status, startDate, endDate },
    );
  }

  @ApiOperation({ summary: 'Courier rejected posts' })
  @ApiResponse({ status: 200, description: 'Rejected posts for courier' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Get('courier/rejected')
  couriersRejectedPosts(@CurrentUser() user: JwtPayload) {
    return this.postService.rejectedPostsForCourier(user);
  }

  @ApiOperation({ summary: 'Get return-requested orders (admin)' })
  @ApiResponse({ status: 200, description: 'Return requested orders list' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('return-requests/list')
  getReturnRequests() {
    return this.postService.getReturnRequests();
  }

  @ApiOperation({
    summary: 'Old posts filter options — region/courier pairs (admin)',
  })
  @ApiResponse({ status: 200, description: 'Distinct region/courier pairs' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR, Roles.LOGIST)
  @Get('old/filter-options')
  oldPostsFilterOptions() {
    return this.postService.oldPostsFilterOptions();
  }

  @ApiOperation({ summary: 'Get post by id' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Post data' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.COURIER,
    Roles.LOGIST,
  )
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.postService.findOne(id);
  }

  @ApiOperation({ summary: 'Get post by scaner' })
  @ApiParam({ name: 'id', description: 'Post pq token' })
  @ApiResponse({ status: 200, description: 'Post data' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR, Roles.COURIER)
  @Get('scan/:id')
  findWithQR(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.postService.findWithQr(id, user);
  }

  @ApiOperation({ summary: 'Get couriers by post id' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Couriers for post' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('courier/:id')
  getCouriersByPostId(@Param('id') id: string) {
    return this.postService.findAllCouriers(id);
  }

  @ApiOperation({ summary: 'Get all orders by post id' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Orders for post' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.COURIER,
    Roles.LOGIST,
  )
  @Get('orders/:id')
  getAllOrdersByPostId(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.postService.getPostsOrders(id, user);
  }

  @ApiOperation({ summary: 'Get rejected orders by post id' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Rejected orders for post' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.COURIER,
    Roles.LOGIST,
  )
  @Get('orders/rejected/:id')
  getAllRejectedOrdersByPostId(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.postService.getRejectedPostsOrders(id, user);
  }

  @ApiOperation({ summary: 'Reassign post to different courier' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Post reassigned to new courier' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Patch('reassign/:id')
  reassignPost(
    @Param('id') id: string,
    @Body() body: { courier_id: string },
    @CurrentUser() user: JwtPayload,
  ) {
    return this.postService.reassignCourier(id, body.courier_id, user);
  }

  @ApiOperation({ summary: 'Send post (assign orders to post)' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Post sent' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Patch(':id')
  sendPost(
    @Param('id') id: string,
    @Body() orderIdsDto: SendPostDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.postService.sendPost(id, orderIdsDto, user);
  }

  @ApiOperation({
    summary: 'Check post (check the order that is exist or not in the post)',
  })
  @ApiParam({ name: 'id', description: 'Order QR token' })
  @ApiResponse({ status: 200, description: 'Order checked' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('check/:id')
  checkPost(@Param('id') id: string, @Body() postIdDto: PostDto) {
    return this.postService.checkPost(id, postIdDto);
  }

  @ApiOperation({
    summary: 'Check post (check the order that is exist or not in the post)',
  })
  @ApiParam({ name: 'id', description: 'Order QR token' })
  @ApiResponse({ status: 200, description: 'Order checked' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Post('check/cancel/:id')
  checkCanceledPost(@Param('id') id: string, @Body() postIdDto: PostDto) {
    return this.postService.checkCancelPost(id, postIdDto);
  }

  @ApiOperation({ summary: 'Receive post (courier)' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Post received' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Patch('receive/:id')
  receivePost(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() receivePostDto: ReceivePostDto,
  ) {
    return this.postService.receivePost(user, id, receivePostDto);
  }

  @ApiOperation({ summary: 'Receive post with scaner (courier)' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Post received' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Patch('receive/scan/:id')
  receivePostWithScan(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ) {
    return this.postService.receivePostWithScanner(user, id);
  }

  @ApiOperation({ summary: 'Receive order (courier)' })
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiResponse({ status: 200, description: 'Order received' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Patch('receive/order/:id')
  receive(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.postService.receiveOrderWithScanerCourier(user, id);
  }

  @ApiOperation({
    summary: 'Receive order by QR token (courier scanner — bittalab)',
    description:
      "Kuryer post ichidagi buyurtmalarni QR skaner orqali bittalab qabul qiladi. Oxirgi buyurtma qabul qilinganda post avtomatik RECEIVED bo'ladi.",
  })
  @ApiParam({ name: 'token', description: 'Order QR code token' })
  @ApiResponse({ status: 200, description: 'Order received via scanner' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Patch('receive/order/scan/token/:token')
  receiveOrderByToken(
    @CurrentUser() user: JwtPayload,
    @Param('token') token: string,
  ) {
    return this.postService.receiveOrderByQrTokenForCourier(token, user);
  }

  @ApiOperation({
    summary: 'Mark order as not delivered — request return (courier)',
    description:
      "Kuryer pochtani qabul qilganidan keyin ham aniq bir buyurtma kelmagan deb belgilashi va qaytarish so'rovini yuborishi mumkin.",
  })
  @ApiParam({ name: 'orderId', description: 'Order ID' })
  @ApiResponse({ status: 200, description: 'Return request submitted' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Patch('order/:orderId/request-return')
  requestOrderReturn(
    @CurrentUser() user: JwtPayload,
    @Param('orderId') orderId: string,
  ) {
    return this.postService.markOrderForReturnRequestByCourier(orderId, user);
  }

  @ApiOperation({
    summary: 'Cancel return request (courier)',
    description:
      "Kuryer noto'g'ri belgilagan qaytarish so'rovini admin approve/reject qilmaguncha bekor qilishi mumkin.",
  })
  @ApiParam({ name: 'orderId', description: 'Order ID' })
  @ApiResponse({ status: 200, description: 'Return request cancelled' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Delete('order/:orderId/request-return')
  cancelOrderReturnRequest(
    @CurrentUser() user: JwtPayload,
    @Param('orderId') orderId: string,
  ) {
    return this.postService.cancelReturnRequestByCourier(orderId, user);
  }

  @ApiOperation({ summary: 'Create canceled post (courier)' })
  @ApiResponse({ status: 201, description: 'Canceled post created' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Post('cancel')
  canceledPost(
    @CurrentUser() user: JwtPayload,
    @Body() ordersArrayDto: OrdersArrayDto,
  ) {
    return this.postService.createCanceledPost(user, ordersArrayDto);
  }

  @ApiOperation({
    summary: 'Send ALL canceled orders to post (courier)',
    description:
      "Kuryerning barcha bekor qilingan buyurtmalarini bir martada qaytarish-postiga yig'adi (sahifalashdan qat'i nazar).",
  })
  @ApiResponse({ status: 200, description: 'All canceled orders sent to post' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  @Post('cancel/all')
  sendAllCanceledOrders(@CurrentUser() user: JwtPayload) {
    return this.postService.sendAllCanceledOrders(user);
  }

  @ApiOperation({ summary: 'Receive canceled post (admin)' })
  @ApiParam({ name: 'id', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Canceled post received' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN, Roles.REGISTRATOR)
  @Post('cancel/receive/:id')
  receiveCanceledPost(
    @Param('id') id: string,
    @Body() ordersArrayDto: OrdersArrayDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.postService.receiveCanceledPost(id, ordersArrayDto, user);
  }

  @ApiOperation({ summary: 'Approve return requests (admin)' })
  @ApiResponse({ status: 200, description: 'Return requests approved' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('return-requests/approve')
  approveReturnRequests(
    @Body() ordersArrayDto: OrdersArrayDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.postService.approveReturnRequests(ordersArrayDto, user);
  }

  @ApiOperation({ summary: 'Reject return requests (admin)' })
  @ApiResponse({ status: 200, description: 'Return requests rejected' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('return-requests/reject')
  rejectReturnRequests(
    @Body() ordersArrayDto: OrdersArrayDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.postService.rejectReturnRequests(ordersArrayDto, user);
  }
}
