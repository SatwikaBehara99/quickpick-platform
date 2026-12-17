import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateSupportTicketDto {
  @ApiProperty({ example: 'Issue with alternative pickup time' })
  @IsString()
  @MinLength(4)
  @MaxLength(140)
  subject!: string;

  @ApiProperty({ example: 'Shop was busy during the requested slot; requesting guidance.' })
  @IsString()
  @MinLength(6)
  @MaxLength(1500)
  message!: string;

  @ApiPropertyOptional({ example: 'cm123order' })
  @IsOptional()
  @IsString()
  orderId?: string;
}
