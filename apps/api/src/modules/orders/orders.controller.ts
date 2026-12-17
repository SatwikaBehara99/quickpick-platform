import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { OrderStatus, UserRole } from '@quickpick/shared-types';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CreateOrderDto } from './dto/create-order.dto';
import { SimulatePaymentDto } from './dto/simulate-payment.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { VerifyPickupDto } from './dto/verify-pickup.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Create a customer pre-order with server-computed totals and pickup code' })
  @ApiResponse({ status: 201, description: 'Pre-order created and stock reserved.' })
  @ApiResponse({ status: 409, description: 'Insufficient product stock.' })
  createOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.createOrder(user.userId, dto);
  }

  @Get('my')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List pre-orders placed by the authenticated customer' })
  listMyOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.ordersService.listCustomerOrders(user.userId);
  }

  @Get('merchant/summary')
  @Roles(UserRole.MERCHANT)
  @ApiOperation({ summary: 'Get order and sales summary metrics for merchant-owned shops' })
  @ApiQuery({ name: 'shopId', required: false, type: String })
  getMerchantSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('shopId') shopId?: string,
  ) {
    return this.ordersService.getMerchantSummary(user.userId, shopId);
  }

  @Post('merchant/verify-pickup')
  @Roles(UserRole.MERCHANT)
  @ApiOperation({ summary: 'Verify a 6-digit pickup code and complete a READY_FOR_PICKUP order' })
  verifyPickup(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyPickupDto,
  ) {
    return this.ordersService.verifyPickupByCode(user.userId, dto);
  }

  @Get('merchant')
  @Roles(UserRole.MERCHANT)
  @ApiOperation({ summary: 'List incoming pre-orders across merchant-owned shops' })
  @ApiQuery({ name: 'status', required: false, enum: OrderStatus })
  @ApiQuery({ name: 'shopId', required: false, type: String })
  listMerchantOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: OrderStatus,
    @Query('shopId') shopId?: string,
  ) {
    return this.ordersService.listMerchantOrders(user.userId, status, shopId);
  }

  @Get(':id')
  @Roles(UserRole.CUSTOMER, UserRole.MERCHANT, UserRole.ADMIN)
  @ApiOperation({ summary: 'Get order details by ID (customer owner, shop merchant, or admin)' })
  getOrderById(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.getOrderById(id, user);
  }

  @Patch(':id/status')
  @Roles(UserRole.MERCHANT)
  @ApiOperation({ summary: 'Update order status (requires pickupCode when marking PICKED_UP)' })
  updateOrderStatus(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateOrderStatus(id, user.userId, dto);
  }

  @Patch(':id/cancel')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Cancel customer-owned PENDING or CONFIRMED pre-order and restore stock' })
  cancelCustomerOrder(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.cancelCustomerOrder(id, user.userId);
  }

  @Post(':id/demo-payment')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({
    summary: 'Simulate UPI demo payment outcome (portfolio simulation only; no real money transferred)',
  })
  simulateDemoPayment(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SimulatePaymentDto,
  ) {
    return this.ordersService.simulateDemoPayment(id, user.userId, dto);
  }
}
