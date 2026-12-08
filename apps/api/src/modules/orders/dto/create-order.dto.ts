import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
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
}

export class CreateOrderDto {
  @ApiProperty({ example: 'shop-hearth-crumb' })
  @IsString()
  shopId!: string;

  @ApiProperty({ type: [CreateOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];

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

  @ApiPropertyOptional({ example: 'Please pack pastries separately' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
