import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { DashboardHotService } from './dashboard-hot.service';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { Roles } from 'src/common/enums';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { JwtPayload } from 'src/common/utils/types/user.type';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly hotService: DashboardHotService,
  ) {}

  /**
   * «Hot balans» — rolga qarab hozirgi pul va buyurtma holati. Davr
   * filtriga bo'ysunmaydi: doim «hozir» va «bugun» (Toshkent vaqti).
   */
  @Get('hot')
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN, Roles.MARKET, Roles.COURIER)
  getHot(@CurrentUser() user: JwtPayload) {
    return this.hotService.getHot(user);
  }

  @Get('overview')
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Start date (ISO string)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    description: 'End date (ISO string)',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN, Roles.REGISTRATOR, Roles.LOGIST)
  getOverview(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getOverview({ startDate, endDate });
  }

  @Get('overview/courier')
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Start date (ISO string)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    description: 'End date (ISO string)',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.COURIER)
  getStatsForCourier(
    @CurrentUser() user: JwtPayload,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getStatsForCourier(user, {
      startDate,
      endDate,
    });
  }

  @Get('overview/market')
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Start date (ISO string)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    description: 'End date (ISO string)',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.MARKET, Roles.OPERATOR)
  getStatsForMarket(
    @CurrentUser() user: JwtPayload,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getStatsForMarket(user, {
      startDate,
      endDate,
    });
  }

  @Get('revenue')
  @ApiQuery({
    name: 'period',
    required: false,
    description: 'Period type: daily, weekly, monthly, yearly',
    enum: ['daily', 'weekly', 'monthly', 'yearly'],
  })
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Start date timestamp (milliseconds)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    description: 'End date timestamp (milliseconds)',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.ADMIN, Roles.SUPERADMIN)
  getRevenueStats(
    @Query('period') period?: 'daily' | 'weekly' | 'monthly' | 'yearly',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getRevenueStats(period, startDate, endDate);
  }
}
