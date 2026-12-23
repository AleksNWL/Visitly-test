import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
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

  if (config.get<string>('SWAGGER_ENABLED', 'true') === 'true') {
    const swagger = new DocumentBuilder()
      .setTitle('Visitly-test API')
      .setDescription('Изолированный API для тестирования умного ассистента Visitly. Только вымышленные данные. Bearer JWT для мастера выдаётся локальной командой npm run --silent token -- 1. Не вводите реальные ключи Visitly.')
      .setVersion('1.0')
      .addBearerAuth({type:'http',scheme:'bearer',bearerFormat:'JWT',description:'JWT тестового мастера, без префикса Bearer'}, 'master-jwt')
      .build();
    const document = SwaggerModule.createDocument(app, swagger);
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: {persistAuthorization:false, displayRequestDuration:true},
      customSiteTitle: 'Visitly-test API',
    });
  }
  const port = Number(config.get('PORT') ?? 3001);
  await app.listen(port, '0.0.0.0');
}

bootstrap();
