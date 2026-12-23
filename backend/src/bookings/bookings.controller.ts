import { Body, Controller, Get, Param, Patch, Post, Query, HttpCode } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { BookingsPageQueryDto } from './dto/bookings-page-query.dto';
import { CreateMasterBookingDto } from './dto/create-master-booking.dto';
import { RescheduleBookingDto, UpdateBookingDto, UpdateBookingAmountDto } from './dto/booking-mutations.dto';
import { BookingsService } from './bookings.service';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  findAll(@CurrentMaster() master: MasterPayload, @Query() query: BookingsPageQueryDto) {
    return this.bookings.findAll(master.sub, query);
  }

  @Post('master')
  createByMaster(@CurrentMaster() master: MasterPayload, @Body() dto: CreateMasterBookingDto) {
    return this.bookings.createByMaster(master.sub, dto);
  }

  @Get('active-count')
  countActive(@CurrentMaster() master:MasterPayload) { return this.bookings.countActive(master.sub); }

  @Get(':id')
  findById(@CurrentMaster() master: MasterPayload, @Param('id') id: string) {
    return this.bookings.findById(master.sub, id);
  }

  @Post(':id/reschedule')
  @HttpCode(200)
  reschedule(@CurrentMaster() master: MasterPayload,@Param('id') id:string,@Body() dto:RescheduleBookingDto) {
    return this.bookings.reschedule(master.sub,id,dto);
  }

  @Patch(':id')
  update(@CurrentMaster() master: MasterPayload,@Param('id') id:string,@Body() dto:UpdateBookingDto) {
    return this.bookings.updateStatus(master.sub,id,dto.status);
  }

  @Patch(':id/amount')
  updateAmount(@CurrentMaster() master: MasterPayload,@Param('id') id:string,@Body() dto:UpdateBookingAmountDto) {
    return this.bookings.updateAmount(master.sub,id,dto);
  }
}
