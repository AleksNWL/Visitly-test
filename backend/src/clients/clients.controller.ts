import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { ClientsService } from './clients.service';

@Controller('clients')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  list(@CurrentMaster() master: MasterPayload) {
    return this.clients.listForMaster(master.sub);
  }

  @Get(':clientId')
  detail(
    @CurrentMaster() master: MasterPayload,
    @Param('clientId', ParseIntPipe) clientId: number,
  ) {
    return this.clients.getForMaster(master.sub, clientId);
  }
}
