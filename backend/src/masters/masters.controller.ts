import { Controller, Get } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { MastersService } from './masters.service';

@Controller('masters')
export class MastersController {
  constructor(private readonly masters: MastersService) {}

  @Get('me')
  findMe(@CurrentMaster() master: MasterPayload) {
    return this.masters.findMe(master.sub);
  }
}
