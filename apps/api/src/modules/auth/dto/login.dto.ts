import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'customer@quickpick.local' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'QuickPick@2026' })
  @IsString()
  @MinLength(1)
  password!: string;
}
