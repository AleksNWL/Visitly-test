import {MasterApi, RouteDoc, asList, clientListSchema, clientDetailSchema, MasterIdParam} from '../common/swagger';
import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { ClientsService } from './clients.service';

@MasterApi('Клиенты')
@Controller('clients')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @RouteDoc('Клиентская база мастера',asList(clientListSchema))
  list(@CurrentMaster() master: MasterPayload) {
    return this.clients.listForMaster(master.sub);
  }

  @Get(':clientId')
  @MasterIdParam('clientId','ID клиента в базе текущего мастера')
  @RouteDoc('Карточка клиента и история визитов',clientDetailSchema,{badRequest:true,notFound:true})
  detail(
    @CurrentMaster() master: MasterPayload,
    @Param('clientId', ParseIntPipe) clientId: number,
  ) {
    return this.clients.getForMaster(master.sub, clientId);
  }
}
