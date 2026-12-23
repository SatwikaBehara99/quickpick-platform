import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateShopDto {
  @ApiProperty({ example: 'bengaluru' })
  @IsString()
  @MaxLength(64)
  cityId!: string;

  @ApiProperty({ example: 'Cornerstone Bakery' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'Indiranagar' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  neighborhood!: string;

  @ApiProperty({ example: 'Bakery' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category!: string;

  @ApiPropertyOptional({ example: 'Freshly baked artisanal bread daily' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ example: '12th Main, Indiranagar, Bengaluru' })
  @IsString()
  @MinLength(5)
  @MaxLength(240)
  address!: string;

  @ApiProperty({ example: 12.9716 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ example: 77.5946 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isOpen?: boolean;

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

  @ApiPropertyOptional({ example: '8:00 AM – 9:00 PM' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  openHours?: string;

  @ApiPropertyOptional({ example: 'Collect at express counter.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  pickupInstructions?: string;
}
