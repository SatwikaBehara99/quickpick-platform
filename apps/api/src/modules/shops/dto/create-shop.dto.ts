import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class CreateShopDto {
  @ApiProperty({ example: 'bengaluru' })
  @IsString()
  cityId!: string;

  @ApiProperty({ example: 'Cornerstone Bakery' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ example: 'Indiranagar' })
  @IsString()
  neighborhood!: string;

  @ApiProperty({ example: 'Bakery' })
  @IsString()
  category!: string;

  @ApiPropertyOptional({ example: 'Freshly baked artisanal bread daily' })
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: '12th Main, Indiranagar, Bengaluru' })
  @IsString()
  @MinLength(5)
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
  openHours?: string;

  @ApiPropertyOptional({ example: 'Collect at express counter.' })
  @IsOptional()
  @IsString()
  pickupInstructions?: string;
}
