import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@quickpick/shared-types';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AdminService } from './admin.service';
import {
  AdminOrdersQueryDto,
  AdminPaginationQueryDto,
  AdminPaymentsQueryDto,
  AdminProductsQueryDto,
  AdminShopsQueryDto,
  AdminSupportTicketsQueryDto,
  AdminUsersQueryDto,
  UpdateSupportTicketDto,
} from './dto/admin-query.dto';
import { ModerateProductDto } from './dto/moderate-product.dto';
import { UpdateShopStatusDto } from './dto/update-shop-status.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get platform-wide PostgreSQL overview metrics' })
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get order trends, shop performance, and top products' })
  getAnalytics() {
    return this.adminService.getAnalytics();
  }

  @Get('shops')
  @ApiOperation({ summary: 'List all platform shops with filters and pagination' })
  listShops(@Query() query: AdminShopsQueryDto) {
    return this.adminService.listShops(query);
  }

  @Get('shops/:id')
  @ApiOperation({ summary: 'Inspect shop details, merchant, products, and recent orders' })
  getShopById(@Param('id') id: string) {
    return this.adminService.getShopById(id);
  }

  @Patch('shops/:id/status')
  @ApiOperation({ summary: 'Approve, reject, suspend, or reactivate a shop' })
  updateShopStatus(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: UpdateShopStatusDto,
  ) {
    return this.adminService.updateShopStatus(id, dto, admin.userId);
  }

  @Get('users')
  @ApiOperation({ summary: 'List customers, merchants, and admins with search and filters' })
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Inspect account details with owned shops and recent orders' })
  getUserById(@Param('id') id: string) {
    return this.adminService.getUserById(id);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Suspend or reactivate a customer or merchant account' })
  updateUserStatus(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(id, admin.userId, dto);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List platform-wide orders with search, status, and date filters' })
  listOrders(@Query() query: AdminOrdersQueryDto) {
    return this.adminService.listOrders(query);
  }

  @Get('products')
  @ApiOperation({ summary: 'List merchant products for platform moderation' })
  listProducts(@Query() query: AdminProductsQueryDto) {
    return this.adminService.listProducts(query);
  }

  @Patch('products/:id/moderation')
  @ApiOperation({ summary: 'Approve, reject, enable, or disable a product' })
  moderateProduct(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: ModerateProductDto,
  ) {
    return this.adminService.moderateProduct(id, dto, admin.userId);
  }

  @Get('payments')
  @ApiOperation({ summary: 'List order payment records clearly marking simulated UPI vs Cash at Shop' })
  listPayments(@Query() query: AdminPaymentsQueryDto) {
    return this.adminService.listPayments(query);
  }

  @Get('activity')
  @ApiOperation({ summary: 'List platform activity and audit log records' })
  listActivityLogs(@Query() query: AdminPaginationQueryDto) {
    return this.adminService.listActivityLogs(query);
  }

  @Get('support-tickets')
  @ApiOperation({ summary: 'List customer and merchant support tickets' })
  listSupportTickets(@Query() query: AdminSupportTicketsQueryDto) {
    return this.adminService.listSupportTickets(query);
  }

  @Patch('support-tickets/:id')
  @ApiOperation({ summary: 'Update support ticket resolution status and admin notes' })
  updateSupportTicket(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: UpdateSupportTicketDto,
  ) {
    return this.adminService.updateSupportTicket(id, admin.userId, dto);
  }
}
