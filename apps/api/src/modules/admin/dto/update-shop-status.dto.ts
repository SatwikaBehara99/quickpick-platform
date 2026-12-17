import { ApiProperty } from '@nestjs/swagger';
import { ShopStatus } from '@quickpick/shared-types';
import { IsEnum } from 'class-validator';

export class UpdateShopStatusDto {
  @ApiProperty({ enum: ShopStatus, example: ShopStatus.APPROVED })
  @IsEnum(ShopStatus)
  status!: ShopStatus;
}
