import {MasterApi, RouteDoc, asList, serviceSchema, MasterIdParam} from '../common/swagger';
import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { ServicesService } from './services.service';

@MasterApi('Услуги')
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  @RouteDoc('Активные услуги мастера',asList(serviceSchema))
  findAll(@CurrentMaster() master: MasterPayload) {
    return this.services.findAll(master.sub);
  }

  @Get(':id')
  @MasterIdParam('id','ID услуги текущего мастера')
  @RouteDoc('Услуга по ID',serviceSchema,{badRequest:true,notFound:true})
  findOne(@CurrentMaster() master: MasterPayload, @Param('id', ParseIntPipe) id: number) {
    return this.services.findOne(master.sub, id);
  }
}
