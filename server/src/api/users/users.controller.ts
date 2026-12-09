import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  Res,
  UseGuards,
  SetMetadata,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { UserService } from './users.service';
import { CreateCourierDto } from './dto/create-courier.dto';
import { UpdateCourierDto } from './dto/update-courier.dto';
import { SignInUserDto } from './dto/signInUserDto';
import { Request, Response } from 'express';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles, Where_deliver } from 'src/common/enums';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { AllowPendingPasswordChange } from 'src/common/utils/password-change.util';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CreateAdminDto } from './dto/create-admin.dto';
import { CreateInvestorDto } from './dto/create-investor.dto';
import { UpdateInvestorDto } from './dto/update-investor.dto';
import { UpdateAdminDto } from './dto/update-admin.dto';
import { SelfGuard } from 'src/common/guards/self.guard';
import { UpdateSelfDto } from './dto/self-update.dto';
import { CreateMarketDto } from './dto/create-market.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateMarketDto } from './dto/update-market.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { TelegramInitData } from './dto/initData.dto';
import { CreateLogistDto } from './dto/create-logist.dto';
import { UpdateLogistDto } from './dto/update-logist.dto';
import { CreateOperatorDto } from './dto/create-operator.dto';
import { UpdateOperatorDto } from './dto/update-operator.dto';
import { UpdateOperatorCommissionDto } from './dto/update-operator-commission.dto';
import { PayOperatorDto } from './dto/pay-operator.dto';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('user')
export class UsersController {
  constructor(private readonly userService: UserService) {}

  @ApiOperation({
    summary: 'Create admin user',
    description: 'Create a new admin user (SuperAdmin only)',
  })
  @ApiResponse({ status: 201, description: 'Admin user created successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - SuperAdmin role required',
  })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBody({ type: CreateAdminDto })
  @ApiResponse({
    status: 201,
    description: 'Created admin',
    schema: {
      example: {
        id: '5f9c2b7e-3a41-4d5c-92f8-0f1a2b3c4d5e',
        name: 'Admin User',
        phone_number: '+998901234567',
        role: 'ADMIN',
        salary: 3000000,
        payment_day: 10,
        status: 'ACTIVE',
        created_at: '2025-01-01T12:00:00.000Z',
        updated_at: '2025-01-01T12:00:00.000Z',
      },
    },
  })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Post('admin')
  create(
    @Body() createAdminDto: CreateAdminDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.createAdmin(createAdminDto, user);
  }

  @ApiOperation({
    summary: 'Create investor user',
    description:
      "Yangi faqat-o'qish investor (ulushdor) akkaunti yaratish (SuperAdmin only)",
  })
  @ApiResponse({ status: 201, description: 'Investor created successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - SuperAdmin required' })
  @ApiResponse({ status: 409, description: 'Phone number already exists' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBody({ type: CreateInvestorDto })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Post('investor')
  createInvestor(
    @Body() createInvestorDto: CreateInvestorDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.createInvestor(createInvestorDto, user);
  }

  @ApiOperation({
    summary: 'Update investor user',
    description: "Investor akkauntini tahrirlash — ism/telefon/parol/status (SuperAdmin only)",
  })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiBody({ type: UpdateInvestorDto })
  @ApiResponse({ status: 200, description: 'Investor updated successfully' })
  @ApiResponse({ status: 404, description: 'Investor not found' })
  @ApiResponse({ status: 409, description: 'Phone number already exists' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Patch('investor/:id')
  updateInvestor(
    @Param('id') id: string,
    @Body() updateInvestorDto: UpdateInvestorDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.updateInvestor(id, updateInvestorDto, user);
  }

  @ApiOperation({
    summary: 'Create registrator user',
    description: 'Create a new registrator user (SuperAdmin/Admin only)',
  })
  @ApiResponse({
    status: 201,
    description: 'Registrator user created successfully',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin role required' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('registrator')
  createRegistrator(
    @Body() createRegistratorDto: CreateAdminDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.createRegistrator(createRegistratorDto, user);
  }

  @ApiOperation({
    summary: 'Create courier user',
    description: 'Create a new courier user (SuperAdmin/Admin only)',
  })
  @ApiResponse({
    status: 201,
    description: 'Courier user created successfully',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin role required' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBody({ type: CreateCourierDto })
  @ApiResponse({
    status: 201,
    description: 'Created courier',
    schema: {
      example: {
        id: '8a8b7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d',
        name: 'Akmal Abdullaev',
        phone_number: '+998901234567',
        region_id: 'f3b2c1d4-5678-90ab-cdef-1234567890ab',
        tariff_home: 10000,
        tariff_center: 8000,
        role: 'COURIER',
        status: 'ACTIVE',
        created_at: '2025-01-01T12:00:00.000Z',
        updated_at: '2025-01-01T12:00:00.000Z',
      },
    },
  })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('courier')
  createCourier(
    @Body() createCourierDto: CreateCourierDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.createCourier(createCourierDto, user);
  }

  @ApiOperation({ summary: 'Create market user' })
  @ApiResponse({ status: 201, description: 'Market user created successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBody({ type: CreateMarketDto })
  @ApiResponse({
    status: 201,
    description: 'Created market',
    schema: {
      example: {
        id: 'b6a5c4d3-2e1f-0a9b-8c7d-6e5f4a3b2c1d',
        name: 'Market 1',
        phone_number: '+998901234567',
        tariff_home: 10000,
        tariff_center: 8000,
        default_tariff: Where_deliver.CENTER,
        role: 'MARKET',
        status: 'ACTIVE',
        created_at: '2025-01-01T12:00:00.000Z',
        updated_at: '2025-01-01T12:00:00.000Z',
      },
    },
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('market')
  createMarket(
    @Body() createMarketDto: CreateMarketDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.createMarket(createMarketDto, user);
  }

  @ApiOperation({ summary: 'Create customer' })
  @ApiResponse({ status: 201, description: 'Customer created successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBody({ type: CreateCustomerDto })
  @ApiResponse({
    status: 201,
    description: 'Created customer',
    schema: {
      example: {
        id: 'c7d8e9f0-a1b2-c3d4-e5f6-1234567890ab',
        name: 'John Doe',
        phone_number: '+998901112233',
        district_id: '2c3f5b7a-1d9e-44f7-8a1b-0a1d2b3c4d5e',
        market_id: '8b2c1a8e-3b6f-4a6e-9a2f-71d8a5c9d123',
        status: 'ACTIVE',
        created_at: '2025-01-01T12:00:00.000Z',
        updated_at: '2025-01-01T12:00:00.000Z',
      },
    },
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Post('customer')
  createCustomer(
    @CurrentUser() user: JwtPayload,
    @Body() createCustomerDto: CreateCustomerDto,
  ) {
    return this.userService.createCustomer(user, createCustomerDto);
  }

  @ApiOperation({
    summary: 'User sign in',
    description: 'Authenticate user and return JWT token',
  })
  @ApiResponse({ status: 200, description: 'User signed in successfully' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiBody({ type: SignInUserDto })
  @ApiResponse({
    status: 200,
    description: 'Signed in response example',
    schema: {
      example: {
        user: {
          id: '728e1a8b-8b4c-4b0a-9d2f-1234567890ab',
          name: 'Admin User',
          role: 'ADMIN',
          phone_number: '+998901234567',
        },
        access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
      },
    },
  })
  // 🛡️ Brute-force himoyasi: har IP'dan 60 soniyada 10 ta login urinishi.
  // Faqat shu endpointga (global emas) — boshqa amallar throttle qilinmaydi.
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('signin')
  async signIn(
    @Body() signInuser: SignInUserDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
  ) {
    return this.userService.signInUser(signInuser, res, req);
  }

  @ApiOperation({ summary: 'Login with telegram' })
  @ApiResponse({ status: 200, description: 'Loggen in with telegram' })
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('telegram/signin')
  telegramLogin(@Body() initData: TelegramInitData, @Req() req: Request) {
    return this.userService.loginTelegram(initData, req);
  }

  @ApiOperation({
    summary: 'Link telegram account to current user',
    description:
      'Used after phone+password login inside Telegram WebApp to link telegram_id so future visits auto-login.',
  })
  @ApiResponse({ status: 200, description: 'Telegram linked' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard)
  @Post('telegram/link')
  linkTelegram(
    @Body() initData: TelegramInitData,
    @CurrentUser() currentUser: JwtPayload,
  ) {
    return this.userService.linkTelegramAccount(initData, currentUser);
  }

  @ApiOperation({
    summary: 'Refresh access token',
    description: 'Use refresh token cookie to get a new access token',
  })
  @ApiResponse({ status: 200, description: 'Token refreshed successfully' })
  @ApiResponse({ status: 401, description: 'Refresh token expired or invalid' })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.userService.refreshToken(req, res);
  }

  @ApiOperation({
    summary: 'User sign out',
    description: 'Sign out user and clear JWT token',
  })
  @ApiResponse({ status: 200, description: 'User signed out successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard)
  @AllowPendingPasswordChange()
  @Post('signout')
  async signOut(@Res({ passthrough: true }) res: Response) {
    return this.userService.signOut(res);
  }

  @ApiOperation({
    summary: 'Get all users',
    description: 'Retrieve all users with optional filtering and pagination',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Search users by name or phone',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'Filter by user status',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    description: 'Filter by user role',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number (default: 1)',
    type: Number,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Items per page (default: 10)',
    type: Number,
  })
  @ApiResponse({ status: 200, description: 'Users retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin role required' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get()
  findAllUsers(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('role') role?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
  ) {
    return this.userService.allUsers({ search, status, role, page, limit });
  }

  @ApiOperation({
    summary: 'Search customer by phone number',
    description:
      'Search for customers by phone number. For market role, only shows customers who have ordered from this market. For other roles, shows all customers.',
  })
  @ApiQuery({
    name: 'phone',
    required: true,
    description: 'Phone number to search (partial match supported)',
  })
  @ApiQuery({
    name: 'market_id',
    required: false,
    description: 'Market ID to filter customers (required for market role)',
  })
  @ApiResponse({
    status: 200,
    description: 'Customer suggestions retrieved successfully',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
  )
  @Get('customer/suggest')
  suggestCustomer(
    @CurrentUser() user: JwtPayload,
    @Query('phone') phone: string,
    @Query('market_id') market_id?: string,
  ) {
    return this.userService.suggestCustomerByPhone(user, phone, market_id);
  }

  @ApiOperation({
    summary: 'Get customer order history',
    description:
      'Get order history for a customer. For market role, only shows orders from this market.',
  })
  @ApiParam({ name: 'id', description: 'Customer ID' })
  @ApiQuery({
    name: 'market_id',
    required: false,
    description: 'Market ID to filter orders (required for market role)',
  })
  @ApiResponse({
    status: 200,
    description: 'Customer order history retrieved successfully',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
    Roles.COURIER,
  )
  @Get('customer/:id/history')
  getCustomerOrderHistory(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Query('market_id') market_id?: string,
  ) {
    return this.userService.getCustomerOrderHistory(user, id, market_id);
  }

  @ApiOperation({ summary: 'List all markets' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiResponse({ status: 200, description: 'Markets retrieved successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.REGISTRATOR,
    Roles.COURIER,
    Roles.LOGIST,
  )
  @Get('markets')
  findAllMarkets(
    @Query('search') search?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
  ) {
    return this.userService.allMarkets(search, page, limit);
  }

  @ApiOperation({ summary: 'List all users except MARKET role' })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Search by name or phone number',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'User status (e.g., ACTIVE, INACTIVE)',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    enum: Object.values(Roles).filter(
      (r) => r !== Roles.MARKET && r !== Roles.CUSTOMER,
    ),
    description: 'Filter by role (any role except MARKET and CUSTOMER)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Page number (default: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Items per page (default: 10)',
  })
  @ApiResponse({
    status: 200,
    description: 'Users (excluding MARKET) retrieved successfully',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('except-market')
  findAllUsersExceptMarket(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('role') role?: Roles,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
  ) {
    return this.userService.allUsersExceptMarket({
      search,
      status,
      role,
      page,
      limit,
    });
  }

  @ApiOperation({ summary: 'List all users with REGISTRATOR and ADMIN roles' })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Search by name or phone number',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'User status (e.g., ACTIVE, INACTIVE)',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    enum: [Roles.REGISTRATOR, Roles.ADMIN],
    description: 'Filter by role (only REGISTRATOR, ADMIN)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Page number (default: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Items per page (default: 10)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Users with roles REGISTRATOR and ADMIN retrieved successfully',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('registrator-and-admin')
  findAllRegistratorAndAdminUsers(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('role') role?: Roles,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
  ) {
    return this.userService.allRegistratorAndAdminUsers({
      search,
      status,
      role,
      page,
      limit,
    });
  }

  @ApiOperation({ summary: 'List all couriers' })
  @ApiResponse({ status: 200, description: 'Couriers retrieved successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR, Roles.LOGIST)
  @Get('couriers')
  findAllCouriers(@Query('search') search?: string) {
    return this.userService.allCouriers(search);
  }

  // ==================== LOGIST ENDPOINTS ====================

  @ApiOperation({ summary: 'Create logist' })
  @ApiResponse({ status: 201, description: 'Logist created successfully' })
  @ApiBody({ type: CreateLogistDto })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('logist')
  createLogist(@Body() dto: CreateLogistDto, @CurrentUser() user: JwtPayload) {
    return this.userService.createLogist(dto, user);
  }

  @ApiOperation({ summary: 'List all logists' })
  @ApiQuery({ name: 'search', required: false })
  @ApiResponse({ status: 200, description: 'Logists retrieved successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('logists')
  findAllLogists(@Query('search') search?: string) {
    return this.userService.allLogists(search);
  }

  @ApiOperation({ summary: 'Update logist' })
  @ApiParam({ name: 'id', description: 'Logist ID' })
  @ApiBody({ type: UpdateLogistDto })
  @ApiResponse({ status: 200, description: 'Logist updated successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Patch('logist/:id')
  updateLogist(
    @Param('id') id: string,
    @Body() dto: UpdateLogistDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.updateLogist(id, dto, user);
  }

  @ApiOperation({ summary: 'Delete logist' })
  @ApiParam({ name: 'id', description: 'Logist ID' })
  @ApiResponse({ status: 200, description: 'Logist deleted successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Delete('logist/:id')
  deleteLogist(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.userService.deleteLogist(id, user);
  }

  // ==================== OPERATOR ENDPOINTS ====================

  @ApiOperation({ summary: 'Create operator for market' })
  @ApiResponse({ status: 201, description: 'Operator created successfully' })
  @ApiBody({ type: CreateOperatorDto })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Post('operator')
  createOperator(
    @Body() dto: CreateOperatorDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.createOperator(dto, user);
  }

  @ApiOperation({ summary: 'Get my operators (market)' })
  @ApiResponse({ status: 200, description: 'Operators list' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Get('my-operators')
  getMyOperators(@CurrentUser() user: JwtPayload) {
    return this.userService.getMyOperators(user);
  }

  /**
   * ⚠️ `my-operators` dan ALOHIDA: u faqat MARKET uchun, bu esa buyurtma
   * YARATADIGAN barcha rollar uchun va faqat `id` + `name` qaytaradi.
   * Marshrut `:id` dan OLDIN turishi shart — aks holda `selectable`
   * `@Get(':id')` ga tushib ketardi.
   */
  @ApiOperation({ summary: 'Buyurtmaga biriktirish uchun operatorlar' })
  @ApiQuery({
    name: 'market_id',
    required: false,
    description: 'Faqat admin/registrator uchun — qaysi marketning operatorlari',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.MARKET,
    Roles.OPERATOR,
    Roles.ADMIN,
    Roles.SUPERADMIN,
    Roles.REGISTRATOR,
  )
  @Get('operators/selectable')
  getSelectableOperators(
    @CurrentUser() user: JwtPayload,
    @Query('market_id') marketId?: string,
  ) {
    return this.userService.getSelectableOperators(user, marketId);
  }

  @ApiOperation({ summary: 'Delete operator' })
  @ApiParam({ name: 'id', description: 'Operator ID' })
  @ApiResponse({ status: 200, description: 'Operator deleted successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Delete('operator/:id')
  deleteOperator(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.userService.deleteOperator(id, user);
  }

  @ApiOperation({ summary: 'Get operator statistics (orders, success rate)' })
  @ApiParam({ name: 'id', description: 'Operator ID' })
  @ApiResponse({ status: 200, description: 'Operator statistics' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Get('operator/:id/stats')
  getOperatorStats(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.userService.getOperatorStats(id, user);
  }

  /**
   * ⚠️ Telefon va parol bu yerda O'ZGARTIRILMAYDI — sabab
   * `UpdateOperatorDto` izohida.
   */
  @ApiOperation({ summary: "Operatorni tahrirlash / bloklash (market)" })
  @ApiParam({ name: 'id', description: 'Operator ID' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Patch('operator/:id')
  updateOperator(
    @Param('id') id: string,
    @Body() dto: UpdateOperatorDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.updateOperator(id, dto, user);
  }

  @ApiOperation({ summary: 'Update operator commission settings' })
  @ApiParam({ name: 'id', description: 'Operator ID' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Patch('operator/:id/commission')
  updateOperatorCommission(
    @Param('id') id: string,
    @Body() dto: UpdateOperatorCommissionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.updateOperatorCommission(id, dto, user);
  }

  @ApiOperation({ summary: 'Get operator balance (earnings - payments)' })
  @ApiParam({ name: 'id', description: 'Operator ID' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Get('operator/:id/balance')
  getOperatorBalance(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.userService.getOperatorBalance(id, user);
  }

  @ApiOperation({ summary: 'Pay operator (market pays earned amount)' })
  @ApiParam({ name: 'id', description: 'Operator ID' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET)
  @Post('operator/:id/pay')
  payOperator(
    @Param('id') id: string,
    @Body() dto: PayOperatorDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.payOperator(id, dto, user);
  }

  @ApiOperation({ summary: 'Get my earnings (operator role)' })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    description: 'Start date YYYY-MM-DD',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    description: 'End date YYYY-MM-DD',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.OPERATOR)
  @Get('my-earnings')
  getMyEarnings(
    @CurrentUser() user: JwtPayload,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.userService.getMyEarnings(user, fromDate, toDate);
  }

  @ApiOperation({ summary: 'Get my orders (operator role)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'Filter by order status',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.OPERATOR)
  @Get('my-orders')
  @ApiQuery({
    name: 'assignment',
    required: false,
    enum: ['pending', 'accepted'],
    description:
      "`pending` — boshqa odam biriktirgan, hali qabul qilinmaganlar",
  })
  getMyOrders(
    @CurrentUser() user: JwtPayload,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
    @Query('status') status?: string,
    @Query('assignment') assignment?: 'pending' | 'accepted',
  ) {
    return this.userService.getMyOrders(user, page, limit, status, assignment);
  }

  /**
   * ⚠️ `@Patch` ishlatiladi va controllerda umumiy `@Patch(':id')` YO'Q —
   * shuning uchun marshrut to'qnashuvi bo'lmaydi.
   */
  @ApiOperation({ summary: 'Biriktirilgan buyurtmani qabul qilish (operator)' })
  @ApiParam({ name: 'id', description: 'Buyurtma ID' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.OPERATOR)
  @Patch('my-orders/:id/accept')
  acceptMyOrder(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.userService.acceptAssignedOrder(id, user);
  }

  @ApiOperation({ summary: 'Biriktirishni rad etish (operator)' })
  @ApiParam({ name: 'id', description: 'Buyurtma ID' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.OPERATOR)
  @Patch('my-orders/:id/reject')
  rejectMyOrder(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.userService.rejectAssignedOrder(id, user);
  }

  @ApiOperation({
    summary: 'Get user profile',
    description: 'Get current user profile information',
  })
  @ApiResponse({ status: 200, description: 'Profile retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.COURIER,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.OPERATOR,
    Roles.LOGIST,
    Roles.INVESTOR,
  )
  @AllowPendingPasswordChange()
  @Get('profile')
  profile(@CurrentUser() user: JwtPayload) {
    return this.userService.profile(user);
  }

  /**
   * Market Telegram tokenini qayta yaratish.
   *
   * ⚠️ `@Body` YO'Q — ataylab. Yangi qiymatni server o'zi yaratadi,
   * tashqaridan qabul qilinmaydi (users.service.ts izohiga qarang).
   *
   * ⚠️ Marshrut `@Get(':id')` dan OLDIN turibdi va POST — `market` segmenti
   * aniq, shuning uchun to'qnashuv yo'q.
   */
  @ApiOperation({ summary: 'Regenerate market telegram token' })
  @ApiParam({ name: 'id', description: 'Market ID' })
  @ApiResponse({ status: 200, description: 'Token regenerated' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Post('market/:id/regenerate-token')
  regenerateMarketToken(
    /**
     * ⚠️ `ParseUUIDPipe` SHART. Usiz noto'g'ri `id` to'g'ridan-to'g'ri
     * Postgres'ga borib `22P02 invalid input syntax for type uuid`
     * beradi, `catchError` esa uni `InternalServerErrorException` ga
     * o'rab, XOM Postgres matnini 500 bilan mijozga uzatadi.
     * Naqsh: extra-cost.controller.ts:159.
     */
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.regenerateMarketToken(id, user);
  }

  /**
   * Marketning Telegram holati — operatorlar va ulangan guruhlar.
   *
   * ⚠️ Marshrut `@Get(':id')` dan OLDIN e'lon qilinadi. Segment soni
   * har xil bo'lgani uchun to'qnashuv bo'lmasligi kerak, lekin NestJS
   * marshrutlarni E'LON TARTIBIDA moslashtiradi — bu yerdagi tartib
   * `operators/selectable` bilan bir xil ehtiyotkorlik (users.controller.ts
   * dagi o'sha izohga qarang).
   */
  @ApiOperation({ summary: 'Market telegram holati (operatorlar + guruhlar)' })
  @ApiParam({ name: 'id', description: 'Market ID' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get('market/:id/telegram')
  marketTelegramOverview(@Param('id', ParseUUIDPipe) id: string) {
    return this.userService.marketTelegramOverview(id);
  }

  /**
   * Telegram guruh ulanishini uzish.
   *
   * ⚠️ IKKI id ham talab qilinadi: `id` (market) va `connectionId`.
   * Faqat `connectionId` bo'yicha o'chirish boshqa marketning
   * ulanishini o'chirish imkonini berardi.
   *
   * ⚠️ Bu QAYTARIB BO'LMAYDIGAN amal (jadvalda soft-delete yo'q) —
   * o'chirilgan qator audit logga yoziladi.
   */
  @ApiOperation({ summary: 'Telegram guruh ulanishini uzish' })
  @ApiParam({ name: 'id', description: 'Market ID' })
  @ApiParam({ name: 'connectionId', description: 'Ulanish ID' })
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Delete('market/:id/telegram/:connectionId')
  disconnectMarketTelegram(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.disconnectMarketTelegram(id, connectionId, user);
  }

  @ApiOperation({ summary: 'Get user by id' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User retrieved successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    /**
     * ⚠️ `user` so'rovchining rolini xizmatga uzatadi: market kartochkasida
     * `market_tg_token` FAQAT SUPERADMIN/ADMIN uchun qo'shiladi
     * (users.service.ts:findOne izohiga qarang).
     */
    return this.userService.findOne(id, user);
  }

  @ApiOperation({ summary: 'Update admin user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiBody({ type: UpdateAdminDto })
  @ApiResponse({ status: 200, description: 'Admin updated successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Patch('admin/:id')
  updateAdmin(
    @Param('id') id: string,
    @Body() updateAdminDto: UpdateAdminDto,
    @CurrentUser() currentUser: JwtPayload,
  ) {
    return this.userService.updateAdmin(id, updateAdminDto, currentUser);
  }

  @ApiOperation({ summary: 'Update registrator user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiBody({ type: UpdateAdminDto })
  @ApiResponse({ status: 200, description: 'Registrator updated successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN)
  @Patch('registrator/:id')
  updateRegistrator(
    @Param('id') id: string,
    @Body() updateRegisDto: UpdateAdminDto,
    @CurrentUser() currentUser: JwtPayload,
  ) {
    return this.userService.updateRegistrator(id, updateRegisDto, currentUser);
  }

  @ApiOperation({ summary: 'Update courier user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiBody({ type: UpdateCourierDto })
  @ApiResponse({ status: 200, description: 'Courier updated successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Patch('courier/:id')
  updateCourier(
    @Param('id') id: string,
    @Body() updateCourierDto: UpdateCourierDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.updateCourier(id, updateCourierDto, user);
  }

  @ApiOperation({ summary: 'Update market user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiBody({ type: UpdateMarketDto })
  @ApiResponse({ status: 200, description: 'Market updated successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Patch('market/:id')
  updateMarket(
    @Param('id') id: string,
    @Body() updateMarketDto: UpdateMarketDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.updateMarket(id, updateMarketDto, user);
  }

  @ApiOperation({ summary: 'Self update user profile' })
  @ApiParam({ name: 'id', description: 'User ID (must match current user)' })
  @ApiBody({ type: UpdateSelfDto })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(
    Roles.SUPERADMIN,
    Roles.ADMIN,
    Roles.COURIER,
    Roles.REGISTRATOR,
    Roles.MARKET,
    Roles.LOGIST,
    Roles.OPERATOR,
    Roles.INVESTOR,
  )
  @AllowPendingPasswordChange()
  @Patch('self')
  selfUpdate(
    @CurrentUser() user: JwtPayload,
    @Body() updateSelfDto: UpdateSelfDto,
  ) {
    return this.userService.selfUpdate(user, updateSelfDto);
  }

  @ApiOperation({ summary: 'Customer address update' })
  @ApiParam({ name: 'id', description: 'Customer id should send here' })
  @ApiBody({ type: UpdateSelfDto })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @UseGuards(JwtGuard, RolesGuard, SelfGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Patch('customer/address/:id')
  updateCustomerAddress(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.userService.updateCustomerAddress(id, dto);
  }

  @ApiOperation({ summary: 'Customer name phone update' })
  @ApiParam({ name: 'id', description: 'Customer id should send here' })
  @ApiBody({ type: UpdateSelfDto })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @UseGuards(JwtGuard, RolesGuard, SelfGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN, Roles.REGISTRATOR)
  @Patch('customer/name-phone/:id')
  updateCustomerNamePhone(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.userService.updateCustomerNamePhone(id, dto);
  }

  @ApiOperation({ summary: 'Delete user by id' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User deleted successfully' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.userService.remove(id, user);
  }

  // ==================== SALARY CRON MANUAL TRIGGER ====================

  @ApiOperation({
    summary: 'Manually trigger monthly salary cron (superadmin only)',
  })
  @ApiResponse({ status: 200, description: 'Salary cron triggered' })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Post('salary/trigger-cron')
  async triggerSalaryCron() {
    await this.userService.handleMonthlySalary();
    return {
      message: 'Salary cron manually triggered',
      timestamp: new Date().toISOString(),
    };
  }
}
