import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { createSensitiveRateLimiter } from './common/middleware/rate-limit.middleware';
import {
  isDevOrTestEnv,
  isSwaggerEnabled,
  resolveCorsOrigins,
  resolveTrustProxyHops,
} from './config/security.config';

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

/** Applies security headers, bounded trust proxy, rate limiting, CORS, Swagger gating, and validation. */
export function configureApp(app: INestApplication, configService = app.get(ConfigService)): {
  port: number;
  swaggerEnabled: boolean;
  trustProxyHops: number;
} {
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const httpLogger = new Logger('HTTP');

  const expressInstance = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
    set?: (setting: string, val: unknown) => void;
  };
  expressInstance.disable?.('x-powered-by');

  const trustProxyHops = resolveTrustProxyHops(configService);
  expressInstance.set?.('trust proxy', trustProxyHops);

  app.use((req: Request & { requestId?: string }, res: Response, next: NextFunction) => {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && SAFE_REQUEST_ID.test(incomingId)
        ? incomingId
        : randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
    if (!isDevOrTestEnv(nodeEnv)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const startMs = Date.now();
    res.on('finish', () => {
      if (nodeEnv !== 'test') {
        const cleanPath = (req.originalUrl || req.url || '').split('?')[0];
        httpLogger.log(
          JSON.stringify({
            requestId,
            method: req.method,
            path: cleanPath,
            statusCode: res.statusCode,
            durationMs: Date.now() - startMs,
            ip: req.ip,
          }),
        );
      }
    });

    next();
  });

  const rateLimitMax = Number(configService.get<string>('RATE_LIMIT_MAX', '60'));
  const rateLimitAuthMax = Number(configService.get<string>('RATE_LIMIT_AUTH_MAX', '30'));
  const rateLimitWindowMs = Number(configService.get<string>('RATE_LIMIT_WINDOW_MS', '60000'));
  app.use(
    createSensitiveRateLimiter({
      maxRequests: Number.isFinite(rateLimitMax) && rateLimitMax > 0 ? rateLimitMax : 60,
      authMaxRequests:
        Number.isFinite(rateLimitAuthMax) && rateLimitAuthMax > 0 ? rateLimitAuthMax : 30,
      windowMs:
        Number.isFinite(rateLimitWindowMs) && rateLimitWindowMs >= 1000
          ? rateLimitWindowMs
          : 60000,
    }),
  );

  const corsOrigins = resolveCorsOrigins(configService);
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerEnabled = isSwaggerEnabled(configService);
  if (swaggerEnabled) {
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
  }

  const port = Number(configService.get<number | string>('PORT', 4000));
  return {
    port: Number.isFinite(port) && port > 0 ? port : 4000,
    swaggerEnabled,
    trustProxyHops,
  };
}
