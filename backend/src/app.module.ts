import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from './prisma/prisma.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { HealthController } from './health/health.controller';
import { MastersController } from './masters/masters.controller';
import { ClientsController } from './clients/clients.controller';
import { ServicesController } from './services/services.controller';
import { SlotsController } from './slots/slots.controller';
import { BookingsController } from './bookings/bookings.controller';
import { MastersService } from './masters/masters.service';
import { ClientsService } from './clients/clients.service';
import { ServicesService } from './services/services.service';
import { SlotsService } from './slots/slots.service';
import { BookingsService } from './bookings/bookings.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'] }),
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN', '365d') },
      }),
      inject: [ConfigService],
    }),
    PrismaModule,
  ],
  controllers: [
    HealthController,
    MastersController,
    ClientsController,
    ServicesController,
    SlotsController,
    BookingsController,
  ],
  providers: [
    MastersService,
    ClientsService,
    ServicesService,
    SlotsService,
    BookingsService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
