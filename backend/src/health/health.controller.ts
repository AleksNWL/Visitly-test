import { ApiTags, ApiServiceUnavailableResponse } from '@nestjs/swagger';
import {RouteDoc, liveSchema, readySchema} from '../common/swagger';
import { Controller, Get, ServiceUnavailableException, VERSION_NEUTRAL } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('Health')
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('ready')
  @RouteDoc('Проверить готовность API и БД',readySchema)
  @ApiServiceUnavailableResponse({description:'База данных недоступна'})
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up' };
    } catch { throw new ServiceUnavailableException('Database unavailable'); }
  }

  @Public()
  @Get('live')
  @RouteDoc('Проверить, что API запущен',liveSchema)
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
