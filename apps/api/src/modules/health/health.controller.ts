import { Controller, Get } from '@nestjs/common';
import { HealthResponse } from '@quickpick/shared-types';
import { PrismaService } from '../../database/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<HealthResponse & { database: string }> {
    let database = 'disconnected';
    if (process.env.DATABASE_URL) {
      try {
        await Promise.race([
          this.prisma.$queryRaw`SELECT 1`,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('DB health timeout')), 1500),
          ),
        ]);
        database = 'connected';
      } catch {
        database = 'unreachable';
      }
    }

    return {
      status: database === 'connected' ? 'ok' : 'degraded',
      service: 'quickpick-api',
      database,
      timestamp: new Date().toISOString(),
    };
  }
}
