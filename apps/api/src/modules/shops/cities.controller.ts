import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ShopsService } from './shops.service';

@ApiTags('Cities')
@Controller('cities')
export class CitiesController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get()
  @ApiOperation({ summary: 'List supported cities and coordinates' })
  listCities() {
    return this.shopsService.listCities();
  }
}
