import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'Cardamom Brioche Bun' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'Pastries' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category!: string;

  @ApiPropertyOptional({ example: 'Soft butter brioche glazed with freshly ground cardamom.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ example: 18000, description: 'Price in integer minor units (paise)' })
  @IsInt()
  @Min(100)
  @Max(100_000_000)
  priceMinor!: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(0)
  @Max(100_000)
  stockCount!: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ example: '1 piece' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  unitLabel?: string;

  @ApiPropertyOptional({ example: 'Fresh batch' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  badge?: string;

  @ApiPropertyOptional({ example: 'https://example.com/product.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
    },
    { message: 'Image URL must be a valid http:// or https:// URL.' },
  )
  imageUrl?: string;
}
