import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateShopProfileDto {
  @ApiPropertyOptional({ example: 'Hearth & Crumb Bakehouse' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'Bakery' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category?: string;

  @ApiPropertyOptional({ example: 'Indiranagar 100ft Rd' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  neighborhood?: string;

  @ApiPropertyOptional({ example: 'Small-batch naturally leavened loaves & morning viennoiserie' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: '412, 100 Feet Road, Indiranagar, Bengaluru' })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(240)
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
  @MaxLength(80)
  openHours?: string;

  @ApiPropertyOptional({ example: 'Collect at express pickup window.' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  pickupInstructions?: string;
}
