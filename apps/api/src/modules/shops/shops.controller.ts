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
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@quickpick/shared-types';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CreateShopDto } from './dto/create-shop.dto';
import { ListShopsQueryDto } from './dto/list-shops.query.dto';
import { UpdateShopOpenDto } from './dto/update-shop-open.dto';
import { UpdateShopProfileDto } from './dto/update-shop-profile.dto';
import { ShopsService } from './shops.service';

@ApiTags('Shops')
@Controller('shops')
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get()
  @ApiOperation({
    summary: 'List nearby approved shops with optional search, category, city, and coordinate filters',
  })
  listShops(@Query() query: ListShopsQueryDto) {
    return this.shopsService.listShops(query);
  }

  @Get('merchant/my')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List shops owned by the authenticated merchant' })
  listMyShops(@CurrentUser() user: AuthenticatedUser) {
    return this.shopsService.listMerchantShops(user.userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get shop details and catalog by shop ID' })
  @ApiQuery({ name: 'lat', required: false, type: Number })
  @ApiQuery({ name: 'lng', required: false, type: Number })
  getShopById(
    @Param('id') id: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    const parsedLat = lat !== undefined ? Number(lat) : undefined;
    const parsedLng = lng !== undefined ? Number(lng) : undefined;
    return this.shopsService.getShopById(
      id,
      Number.isFinite(parsedLat) ? parsedLat : undefined,
      Number.isFinite(parsedLng) ? parsedLng : undefined,
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new shop (Merchant only)' })
  createShop(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateShopDto,
  ) {
    return this.shopsService.createShop(user.userId, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update shop profile details (Merchant owner only)' })
  updateProfile(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateShopProfileDto,
  ) {
    return this.shopsService.updateShopProfile(id, user.userId, dto);
  }

  @Patch(':id/open')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Toggle shop open/closed status (Merchant owner only)' })
  updateOpenStatus(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateShopOpenDto,
  ) {
    return this.shopsService.updateShopOpenStatus(id, user.userId, dto.isOpen);
  }
}
