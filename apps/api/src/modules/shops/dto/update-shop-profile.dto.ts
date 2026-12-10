import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateShopProfileDto {
  @ApiPropertyOptional({ example: 'Hearth & Crumb Bakehouse' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ example: 'Bakery' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  category?: string;

  @ApiPropertyOptional({ example: 'Indiranagar 100ft Rd' })
  @IsOptional()
  @IsString()
  neighborhood?: string;

  @ApiPropertyOptional({ example: 'Small-batch naturally leavened loaves & morning viennoiserie' })
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '412, 100 Feet Road, Indiranagar, Bengaluru' })
  @IsOptional()
  @IsString()
  @MinLength(5)
  address?: string;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  prepMinutesMin?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  prepMinutesMax?: number;

  @ApiPropertyOptional({ example: '7:30 AM – 8:30 PM' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  openHours?: string;

  @ApiPropertyOptional({ example: 'Collect at express pickup window.' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  pickupInstructions?: string;
}
