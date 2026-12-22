import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiPropertyOptional({ example: 'customer@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    example: '+919876543210',
    description: 'Customer email address or phone number',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  identifier?: string;

  @ApiProperty({ example: 'StrongPassword@123' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
