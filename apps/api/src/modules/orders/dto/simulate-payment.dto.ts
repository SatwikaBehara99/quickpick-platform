import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class SimulatePaymentDto {
  @ApiProperty({ enum: ['APPROVE', 'FAIL'], example: 'APPROVE' })
  @IsIn(['APPROVE', 'FAIL'])
  outcome!: 'APPROVE' | 'FAIL';
}
