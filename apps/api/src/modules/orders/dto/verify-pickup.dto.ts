import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';

export class VerifyPickupDto {
  @ApiProperty({ example: '482910', description: '6-digit customer pickup verification code' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Pickup verification code must be a 6-digit number.' })
  pickupCode!: string;

  @ApiPropertyOptional({ example: 'shop-hearth-crumb' })
  @IsOptional()
  @IsString()
  shopId?: string;
}
