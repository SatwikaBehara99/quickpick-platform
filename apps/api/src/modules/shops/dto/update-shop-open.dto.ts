import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateShopOpenDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  isOpen!: boolean;
}
