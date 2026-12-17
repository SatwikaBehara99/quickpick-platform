import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'priya@example.com' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  phone?: string;

  @ApiProperty({ example: 'QuickPick@123', minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password!: string;

  @ApiProperty({ example: 'Priya Sharma' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName!: string;
}

export class RegisterMerchantDto extends RegisterDto {
  @ApiProperty({ example: '+919848012345' })
  @IsString()
  @MinLength(10)
  @MaxLength(24)
  declare phone: string;

  @ApiProperty({ example: 'Sri Kanaka Mahalakshmi Tiffins' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  shopName!: string;

  @ApiProperty({ example: 'Food & Tiffins' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  shopCategory!: string;

  @ApiProperty({ example: 'MG Road, Near Clock Tower, Vizianagaram' })
  @IsString()
  @MinLength(5)
  @MaxLength(240)
  shopAddress!: string;

  @ApiProperty({ example: 'vizianagaram' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  cityId!: string;

  @ApiPropertyOptional({ example: 'Fort Junction' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  neighborhood?: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Priya Sharma' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  phone?: string;

  @ApiPropertyOptional({ example: 'Flat 302, Sai Arcade, MG Road' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  addressLine?: string;

  @ApiPropertyOptional({ example: 'Vizianagaram' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional({ example: 'Andhra Pradesh' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  state?: string;

  @ApiPropertyOptional({ example: '535002' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  pincode?: string;

  @ApiPropertyOptional({ example: 'Call on arrival near gate 2' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  profileNote?: string;
}
