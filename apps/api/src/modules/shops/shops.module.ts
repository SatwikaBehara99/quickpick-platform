import { Module } from '@nestjs/common';
import { CitiesController } from './cities.controller';
import { ShopsController } from './shops.controller';
import { ShopsService } from './shops.service';

@Module({
  controllers: [CitiesController, ShopsController],
  providers: [ShopsService],
  exports: [ShopsService],
})
export class ShopsModule {}
