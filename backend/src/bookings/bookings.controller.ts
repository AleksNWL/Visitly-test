import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { BookingsPageQueryDto } from './dto/bookings-page-query.dto';
import { CreateMasterBookingDto } from './dto/create-master-booking.dto';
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

  @Get(':id')
  findById(@CurrentMaster() master: MasterPayload, @Param('id', ParseIntPipe) id: number) {
    return this.bookings.findById(master.sub, id);
  }
}
