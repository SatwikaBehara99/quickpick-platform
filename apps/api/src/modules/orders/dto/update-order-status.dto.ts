import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderStatus } from '@quickpick/shared-types';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: OrderStatus, example: OrderStatus.CONFIRMED })
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  @ApiPropertyOptional({
    example: '482910',
    description: 'Required when transitioning an order to PICKED_UP',
  })
  @IsOptional()
  @IsString()
  pickupCode?: string;

  @ApiPropertyOptional({
    example: 'Requested item is currently out of stock today.',
    description: 'Required when rejecting an order (status = REJECTED)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  rejectionReason?: string;
}
