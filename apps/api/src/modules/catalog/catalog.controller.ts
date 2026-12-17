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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@quickpick/shared-types';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CatalogService } from './catalog.service';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products.query.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@ApiTags('Products')
@Controller()
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('products/categories')
  @ApiOperation({ summary: 'List distinct product categories across approved shops' })
  listCategories() {
    return this.catalogService.listCategories();
  }

  @Get('products/suggestions')
  @ApiOperation({ summary: 'Get live catalog suggestions matching partial text and local aliases' })
  suggestProducts(
    @Query('q') q = '',
    @Query('cityId') cityId?: string,
    @Query('shopId') shopId?: string,
    @Query('lat') latRaw?: string,
    @Query('lng') lngRaw?: string,
    @Query('radiusKm') radiusRaw?: string,
  ) {
    const lat = latRaw !== undefined && latRaw !== '' ? Number(latRaw) : undefined;
    const lng = lngRaw !== undefined && lngRaw !== '' ? Number(lngRaw) : undefined;
    const radiusKm =
      radiusRaw !== undefined && radiusRaw !== '' ? Number(radiusRaw) : undefined;
    return this.catalogService.suggestProducts({
      q,
      cityId,
      shopId,
      lat: Number.isFinite(lat) ? lat : undefined,
      lng: Number.isFinite(lng) ? lng : undefined,
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : undefined,
    });
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Get product details by product ID' })
  getProductById(@Param('id') id: string) {
    return this.catalogService.getProductById(id);
  }

  @Get('shops/:shopId/products')
  @ApiOperation({ summary: 'List products for a shop with category, stock, and search filters' })
  listShopProducts(
    @Param('shopId') shopId: string,
    @Query() query: ListProductsQueryDto,
  ) {
    return this.catalogService.listShopProducts(shopId, query);
  }

  @Post('shops/:shopId/products')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a product in a merchant-owned shop' })
  createProduct(
    @Param('shopId') shopId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProductDto,
  ) {
    return this.catalogService.createProduct(shopId, user.userId, dto);
  }

  @Patch('products/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a product (Merchant owner only)' })
  updateProduct(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProductDto,
  ) {
    return this.catalogService.updateProduct(id, user.userId, dto);
  }
}
