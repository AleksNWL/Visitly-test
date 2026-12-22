import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { ServicesService } from './services.service';

@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  findAll(@CurrentMaster() master: MasterPayload) {
    return this.services.findAll(master.sub);
  }

  @Get(':id')
  findOne(@CurrentMaster() master: MasterPayload, @Param('id', ParseIntPipe) id: number) {
    return this.services.findOne(master.sub, id);
  }
}
