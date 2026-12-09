import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { SmartSearchDto } from './dto/smart-search.dto';

@ApiTags('AI Smart Search')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('smart-search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Parse natural-language customer intent with Gemini (and deterministic fallback) and match real PostgreSQL shops/products',
  })
  @ApiResponse({
    status: 200,
    description: 'Extracted structured intent plus PostgreSQL catalog matches.',
  })
  smartSearch(@Body() dto: SmartSearchDto) {
    return this.aiService.smartSearch(dto);
  }
}
