import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProductModerationStatus } from '@quickpick/shared-types';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';

export class ModerateProductDto {
  @ApiPropertyOptional({ enum: ProductModerationStatus })
  @IsOptional()
  @IsEnum(ProductModerationStatus)
  moderationStatus?: ProductModerationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}
