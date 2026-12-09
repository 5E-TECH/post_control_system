import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AcceptRoles } from 'src/common/decorator/roles.decorator';
import { CurrentUser } from 'src/common/decorator/user.decorator';
import { Roles } from 'src/common/enums';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { JwtPayload } from 'src/common/utils/types/user.type';
import {
  CreateExpenseCategoryDto,
  UpdateExpenseCategoryDto,
} from './expense-category.dto';
import { ExpenseCategoryService } from './expense-category.service';

/**
 * Qo'lda chiqim kategoriyalari (`FEATURE_EXPENSE_CATEGORIES`).
 *
 * Ro'yxat — chiqim qila oladiganlar (superadmin, admin) uchun; qo'shish,
 * tahrirlash, o'chirish — faqat superadmin. Flag o'chiq serverda ro'yxat
 * `enabled: false` qaytaradi, qolganlari 404.
 */
@ApiTags('Cash Box — expense categories')
@ApiBearerAuth()
@Controller('cashbox/expense-categories')
export class ExpenseCategoryController {
  constructor(private readonly service: ExpenseCategoryService) {}

  @ApiOperation({
    summary: 'Qo‘lda chiqim kategoriyalari (+ flag holati `enabled`)',
  })
  @ApiResponse({ status: 200 })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN, Roles.ADMIN)
  @Get()
  list() {
    return this.service.list();
  }

  @ApiOperation({ summary: 'Kategoriya qo‘shish (superadmin)' })
  @ApiResponse({ status: 201 })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Post()
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateExpenseCategoryDto,
  ) {
    return this.service.create(user, dto);
  }

  @ApiOperation({
    summary: 'Kategoriyani tahrirlash (superadmin; standarti — 403)',
  })
  @ApiParam({ name: 'id', type: String })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateExpenseCategoryDto,
  ) {
    return this.service.update(user, id, dto);
  }

  @ApiOperation({
    summary: 'Kategoriyani o‘chirish (yumshoq; superadmin; standarti — 403)',
  })
  @ApiParam({ name: 'id', type: String })
  @UseGuards(JwtGuard, RolesGuard)
  @AcceptRoles(Roles.SUPERADMIN)
  @Delete(':id')
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.service.remove(user, id);
  }
}
