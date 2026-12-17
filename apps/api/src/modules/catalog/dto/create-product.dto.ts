import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'Cardamom Brioche Bun' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ example: 'Pastries' })
  @IsString()
  category!: string;

  @ApiPropertyOptional({ example: 'Soft butter brioche glazed with freshly ground cardamom.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 18000, description: 'Price in integer minor units (paise)' })
  @IsInt()
  @Min(100)
  priceMinor!: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(0)
  stockCount!: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ example: '1 piece' })
  @IsOptional()
  @IsString()
  unitLabel?: string;

  @ApiPropertyOptional({ example: 'Fresh batch' })
  @IsOptional()
  @IsString()
  badge?: string;

  @ApiPropertyOptional({ example: 'https://example.com/product.jpg' })
  @IsOptional()
  @IsString()
  imageUrl?: string;
}
