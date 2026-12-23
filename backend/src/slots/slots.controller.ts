import {MasterApi, RouteDoc, ServiceQueries, DateQuery, slotSchema, availabilitySchema} from '../common/swagger';
import { Controller, Get, Query } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { GetMasterBookableQueryDto, GetMasterBookableAvailabilityQueryDto } from './dto/get-master-bookable-query.dto';
import { SlotsService } from './slots.service';

@MasterApi('Свободное время')
@Controller('slots')
export class SlotsController {
  constructor(private readonly slots: SlotsService) {}

  @Get('master/bookable')
  @ServiceQueries() @DateQuery('date')
  @RouteDoc('Свободные старты на день',slotSchema,{description:'Сетка 30 минут. Учитывает суммарную длительность услуг, визиты и буферы. Время в UTC.',badRequest:true,notFound:true})
  findMasterSmartBookable(
    @CurrentMaster() master: MasterPayload,
    @Query() query: GetMasterBookableQueryDto,
  ) {
    return this.slots.findMasterSmartBookable(master.sub, query);
  }

  @Get('master/bookable-availability')
  @ServiceQueries() @DateQuery('from') @DateQuery('to')
  @RouteDoc('Дни со свободными стартами',availabilitySchema,{description:'Диапазон дат включительно, не более 62 дней.',badRequest:true,notFound:true})
  findMasterSmartBookableAvailability(@CurrentMaster() master:MasterPayload,@Query() query:GetMasterBookableAvailabilityQueryDto) {
    return this.slots.findMasterSmartBookableAvailability(master.sub,query);
  }
}
