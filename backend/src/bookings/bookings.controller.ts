import { ApiBody } from '@nestjs/swagger';
import {MasterApi, RouteDoc, BookingKeyParam, BookingsQueries, bookingsPage, bookingDetail, activeCountSchema} from '../common/swagger';
import { Body, Controller, Get, Param, Patch, Post, Query, HttpCode } from '@nestjs/common';
import { CurrentMaster } from '../common/decorators/current-master.decorator';
import { MasterPayload } from '../common/interfaces/master-payload.interface';
import { BookingsPageQueryDto } from './dto/bookings-page-query.dto';
import { CreateMasterBookingDto } from './dto/create-master-booking.dto';
import { RescheduleBookingDto, UpdateBookingDto, UpdateBookingAmountDto } from './dto/booking-mutations.dto';
import { BookingsService } from './bookings.service';

@MasterApi('Записи')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @BookingsQueries()
  @RouteDoc('Записи мастера с пагинацией',bookingsPage,{description:'from/to передаются вместе, максимум 92 дня включительно.',badRequest:true,notFound:true})
  findAll(@CurrentMaster() master: MasterPayload, @Query() query: BookingsPageQueryDto) {
    return this.bookings.findAll(master.sub, query);
  }

  @Post('master')
  @ApiBody({type:CreateMasterBookingDto,examples:{existing:{summary:'Существующий клиент',value:{serviceIds:[2],clientId:1,startTime:'2027-01-15T12:00:00Z'}},newClient:{summary:'Новый клиент',value:{serviceIds:[2,4],clientName:'София',startTime:'2027-01-15T12:00:00Z',bufferMinutes:15}}}})
  @RouteDoc('Создать запись от имени мастера',bookingDetail,{description:'Поддерживает запись вне смены и задним числом. Подтверждение действия должно быть в слое ассистента, до вызова API.',created:true,badRequest:true,notFound:true,conflict:true})
  createByMaster(@CurrentMaster() master: MasterPayload, @Body() dto: CreateMasterBookingDto) {
    return this.bookings.createByMaster(master.sub, dto);
  }

  @Get('active-count')
  @RouteDoc('Количество активных записей мастера',activeCountSchema)
  countActive(@CurrentMaster() master:MasterPayload) { return this.bookings.countActive(master.sub); }

  @Get(':id')
  @BookingKeyParam()
  @RouteDoc('Получить запись по ID или reference',bookingDetail,{notFound:true})
  findById(@CurrentMaster() master: MasterPayload, @Param('id') id: string) {
    return this.bookings.findById(master.sub, id);
  }

  @Post(':id/reschedule')
  @BookingKeyParam() @ApiBody({type:RescheduleBookingDto})
  @RouteDoc('Перенести запись',bookingDetail,{badRequest:true,notFound:true,conflict:true})
  @HttpCode(200)
  reschedule(@CurrentMaster() master: MasterPayload,@Param('id') id:string,@Body() dto:RescheduleBookingDto) {
    return this.bookings.reschedule(master.sub,id,dto);
  }

  @Patch(':id')
  @BookingKeyParam() @ApiBody({type:UpdateBookingDto})
  @RouteDoc('Изменить статус записи',bookingDetail,{badRequest:true,notFound:true})
  update(@CurrentMaster() master: MasterPayload,@Param('id') id:string,@Body() dto:UpdateBookingDto) {
    return this.bookings.updateStatus(master.sub,id,dto.status);
  }

  @Patch(':id/amount')
  @BookingKeyParam() @ApiBody({type:UpdateBookingAmountDto})
  @RouteDoc('Изменить или сбросить итоговую сумму',bookingDetail,{badRequest:true,notFound:true})
  updateAmount(@CurrentMaster() master: MasterPayload,@Param('id') id:string,@Body() dto:UpdateBookingAmountDto) {
    return this.bookings.updateAmount(master.sub,id,dto);
  }
}
