import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './app.bootstrap';
import { AppModule } from './app.module';
import { StructuredLogger } from './common/logging/structured-logger';
import { isDevOrTestEnv } from './config/security.config';

async function bootstrap() {
  const isLocal = isDevOrTestEnv(process.env.NODE_ENV);
  const app = await NestFactory.create(AppModule, {
    ...(isLocal ? {} : { logger: new StructuredLogger(true) }),
  });

  const { port, swaggerEnabled, trustProxyHops } = configureApp(app);
  await app.listen(port);

  const startupLogger = new Logger('Bootstrap');
  startupLogger.log(
    `Quick Pick API listening on http://localhost:${port}/api (trustProxy=${trustProxyHops}, swagger=${swaggerEnabled})`,
  );
  if (swaggerEnabled) {
    startupLogger.log(`Swagger docs available at http://localhost:${port}/api/docs`);
  }
}

void bootstrap();
