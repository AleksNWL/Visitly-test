import { Controller, Get, Query } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { GetMasterBookableQueryDto, GetMasterBookableAvailabilityQueryDto } from './dto/get-master-bookable-query.dto';
import { SlotsService } from './slots.service';

@Controller('slots')
export class SlotsController {
  constructor(private readonly slots: SlotsService) {}

  @Get('master/bookable')
  findMasterSmartBookable(
    @CurrentMaster() master: MasterPayload,
    @Query() query: GetMasterBookableQueryDto,
  ) {
    return this.slots.findMasterSmartBookable(master.sub, query);
  }

  @Get('master/bookable-availability')
  findMasterSmartBookableAvailability(@CurrentMaster() master:MasterPayload,@Query() query:GetMasterBookableAvailabilityQueryDto) {
    return this.slots.findMasterSmartBookableAvailability(master.sub,query);
  }
}
