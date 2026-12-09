import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { createSensitiveRateLimiter } from './common/middleware/rate-limit.middleware';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  const expressInstance = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
  };
  expressInstance.disable?.('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
    next();
  });

  const rateLimitMax = Number(configService.get<string>('RATE_LIMIT_MAX', '60'));
  const rateLimitWindowMs = Number(configService.get<string>('RATE_LIMIT_WINDOW_MS', '60000'));
  app.use(
    createSensitiveRateLimiter({
      maxRequests: Number.isFinite(rateLimitMax) && rateLimitMax > 0 ? rateLimitMax : 60,
      windowMs: Number.isFinite(rateLimitWindowMs) && rateLimitWindowMs >= 1000 ? rateLimitWindowMs : 60000,
    }),
  );

  const corsOrigins = configService
    .get<string>('CORS_ORIGINS', 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Quick Pick API')
    .setDescription(
      'Modular Monolith REST API for Quick Pick local-shop pre-orders and express pickup.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get<number>('PORT', 4000);
  await app.listen(port);
  console.log(`Quick Pick API listening on http://localhost:${port}/api`);
  console.log(`Swagger docs available at http://localhost:${port}/api/docs`);
}

void bootstrap();
