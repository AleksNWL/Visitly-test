import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  const origins = config.get<string>('CORS_ORIGINS', '').split(',').map(s => s.trim()).filter(Boolean);
  if (origins.length) app.enableCors({ origin: origins, credentials: false });
  app.enableShutdownHooks();

  const port = Number(config.get('PORT') ?? 3001);
  await app.listen(port, '0.0.0.0');
}

bootstrap();
