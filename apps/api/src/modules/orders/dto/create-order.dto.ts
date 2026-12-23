import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod, ScheduleMode } from '@quickpick/shared-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateOrderItemDto {
  @ApiProperty({ example: 'prod-hc-1' })
  @IsString()
  productId!: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  quantity!: number;

  @ApiPropertyOptional({
    example: 'Mirchi Bajjis',
    description: 'Original customer request text preserved even when matched to a catalog unit price',
  })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  customText?: string;
}

export class CreateCustomOrderItemDto {
  @ApiProperty({ example: '3 White Notebooks, 200 Pages' })
  @IsString()
  @MinLength(2)
  @MaxLength(240)
  customText!: string;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: 50 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  quantity?: number;

  @ApiPropertyOptional({ example: '3 pcs' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  requestedQuantityText?: string;
}

export class CreateOrderDto {
  @ApiProperty({ example: 'shop-hearth-crumb' })
  @IsString()
  shopId!: string;

  @ApiPropertyOptional({ type: [CreateOrderItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items?: CreateOrderItemDto[];

  @ApiPropertyOptional({ type: [CreateCustomOrderItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateCustomOrderItemDto)
  customItems?: CreateCustomOrderItemDto[];

  @ApiPropertyOptional({ enum: ScheduleMode, example: ScheduleMode.READY_BY })
  @IsOptional()
  @IsEnum(ScheduleMode)
  scheduleMode?: ScheduleMode;

  @ApiPropertyOptional({ example: '2026-12-15T14:00:00.000Z' })
  @IsOptional()
  @IsString()
  requestedTime?: string;

  @ApiPropertyOptional({ example: 'Express Pickup (Ready in 15–20 mins)' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  pickupWindowLabel?: string;

  @ApiPropertyOptional({ example: 20, description: 'Pickup window offset in minutes from now' })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(720)
  pickupOffsetMinutes?: number;

  @ApiPropertyOptional({ enum: PaymentMethod, example: PaymentMethod.CASH_AT_SHOP })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ example: 'Please pack pastries separately' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
