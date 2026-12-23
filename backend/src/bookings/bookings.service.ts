import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingAmountStatus, BookingPaymentStatus, BookingSource, BookingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMasterBookingDto } from './dto/create-master-booking.dto';
import { BookingsPageQueryDto } from './dto/bookings-page-query.dto';
import { randomInt } from 'node:crypto';
import { addMinutesUtc, DAY_MINUTES, inclusiveDayCount, ymdInZone, zonedLocalToUtc, validYmd } from '../common/time';
import { phoneKey } from '../common/validation';
import { lockCalendar, assertCalendarFree, ACTIVE } from './calendar';
import { RescheduleBookingDto, UpdateBookingAmountDto } from './dto/booking-mutations.dto';

const transitions: Record<BookingStatus, BookingStatus[]> = {
  PENDING:['PENDING','CONFIRMED','DECLINED','CANCELLED'],
  CONFIRMED:['CONFIRMED','COMPLETED','CANCELLED'],
  AWAITING_CLIENT:['AWAITING_CLIENT','CANCELLED'],
  CANCELLED:['CANCELLED'], COMPLETED:['COMPLETED'], DECLINED:['DECLINED']
};

function defaultAmount(lines:Array<{price:number,priceFrom:number|null,priceTo:number|null}>):number|null {
  if (!lines.length) return null;
  let amount=0;
  for (const s of lines) {
    if (s.price>0) amount+=s.price;
    else if (s.priceFrom && s.priceTo) amount+=Math.round((s.priceFrom+s.priceTo)/2);
    else return null;
  }
  return Math.round(amount/100)*100;
}
function checkedInterval(value:string, duration:number, timezone:string) {
  const startTime = new Date(value), endTime=addMinutesUtc(startTime,duration);
  if (!Number.isFinite(startTime.getTime()) || startTime.getUTCSeconds() || startTime.getUTCMilliseconds() ||
      !Number.isInteger(duration) || duration<5 || duration>480) throw new BadRequestException('Некорректное время или длительность');
  const date = ymdInZone(startTime,timezone);
  if (ymdInZone(endTime,timezone) !== date && endTime.getTime() !== zonedLocalToUtc(date,DAY_MINUTES,timezone).getTime())
    throw new BadRequestException('Запись должна укладываться в один календарный день');
  return {startTime,endTime};
}

const DETAIL_INCLUDE = {
  client: true,
  master: true,
  bookingServices: { orderBy: { sortOrder: 'asc' as const } },
} satisfies Prisma.BookingInclude;

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(masterId: number, query: BookingsPageQueryDto) {
    const master = await this.requireMaster(masterId);
    const where: Prisma.BookingWhereInput = { masterId };
    if (query.from !== undefined || query.to !== undefined) {
      if (!query.from || !query.to || !validYmd(query.from) || !validYmd(query.to) ||
          inclusiveDayCount(query.from,query.to)<1 || inclusiveDayCount(query.from,query.to)>92) {
        throw new BadRequestException('Некорректный диапазон from/to: от 1 до 92 дней');
      }
      where.startTime = {
        gte: zonedLocalToUtc(query.from, 0, master.timezone),
        lt: zonedLocalToUtc(query.to, DAY_MINUTES, master.timezone),
      };
    }
    if (query.cursor !== undefined && !await this.prisma.booking.findFirst({where:{...where,id:query.cursor},select:{id:true}}))
      throw new BadRequestException('Некорректный cursor');
    const order = query.order ?? 'desc';
    const take = query.limit ?? 20;
    const rows = await this.prisma.booking.findMany({
      where,
      include: DETAIL_INCLUDE,
      orderBy: [{ startTime: order },{id:order}],
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > take;
    const data = hasMore ? rows.slice(0, take) : rows;
    return {
      data: data.map((b) => this.toListItem(b)),
      nextCursor: hasMore ? data[data.length - 1].id : null,
    };
  }

  async countActive(masterId:number) {
    return {count:await this.prisma.booking.count({where:{masterId,status:{in:ACTIVE},endTime:{gt:new Date()}}})};
  }

  async findById(masterId:number,key:string) {
    return this.toDetail(await this.scopedBooking(this.prisma,masterId,key));
  }

  private async scopedBooking(db:Prisma.TransactionClient,masterId:number,key:string) {
    if (!/^\d+$/.test(key) || key.length>10) throw new NotFoundException('Бронирование не найдено');
    // Keep references scoped; numeric ID fallback is restricted to valid database IDs.
    const byReference=await db.booking.findFirst({where:{masterId,reference:key},include:DETAIL_INCLUDE});
    const id=Number(key);
    const booking=byReference ?? (Number.isSafeInteger(id) && id>0 && id<=2147483647 ?
      await db.booking.findFirst({where:{id,masterId},include:DETAIL_INCLUDE}) : null);
    if (!booking) throw new NotFoundException('Бронирование не найдено');
    return booking;
  }

  async createByMaster(masterId: number, dto: CreateMasterBookingDto) {
    const master = await this.requireMaster(masterId);
    const serviceIds = dto.serviceIds?.length ? dto.serviceIds : dto.serviceId ? [dto.serviceId] : [];
    if (!serviceIds.length || (dto.serviceId !== undefined && dto.serviceIds?.length && (dto.serviceIds.length!==1 || dto.serviceIds[0]!==dto.serviceId)))
      throw new BadRequestException('Укажите serviceIds или одну serviceId');
    const phone = dto.clientPhone?.trim() ? phoneKey(dto.clientPhone) : null;
    if (dto.clientPhone?.trim() && !phone) throw new BadRequestException('Некорректный номер телефона');
    const telegramUsername=dto.clientTelegramUsername?.trim() || null;
    if (telegramUsername && !/^[A-Za-z0-9_]{5,64}$/.test(telegramUsername)) throw new BadRequestException('Некорректный Telegram username');

    const booking=await this.prisma.$transaction(async tx=>{
      await lockCalendar(tx,master.id);
      const services=await tx.service.findMany({where:{id:{in:serviceIds},masterId,deletedAt:null}});
      if (services.length!==serviceIds.length) throw new NotFoundException('Service not found');
      const byId=new Map(services.map(s=>[s.id,s]));
      const ordered=serviceIds.map(id=>byId.get(id)!);
      const {startTime,endTime}=checkedInterval(dto.startTime,dto.durationMinutes ?? ordered.reduce((sum,s)=>sum+s.durationMinutes,0),master.timezone);
      const bufferMinutes=dto.bufferMinutes ?? 0;
      await assertCalendarFree(tx,masterId,startTime,addMinutesUtc(endTime,bufferMinutes));
      const scoped:Prisma.ClientWhereInput={OR:[{bookings:{some:{masterId}}},{masters:{some:{id:masterId}}}]};
      let clientId=dto.clientId;
      if (clientId==null && phone) {
        const candidates=await tx.client.findMany({where:{...scoped,phone:{not:null}},select:{id:true,name:true,phone:true}});
        const matches=candidates.filter(c=>phoneKey(c.phone)===phone);
        if(matches.length>1 || (matches[0] && matches[0].name.trim().toLowerCase()!==dto.clientName?.trim().toLowerCase()))
          throw new ConflictException('Этот телефон уже есть в базе. Выберите карточку клиента вручную');
        clientId=matches[0]?.id;
      }
      let client;
      if (clientId!=null) {
        client=await tx.client.findFirst({where:{...scoped,id:clientId}});
        if(!client) throw new NotFoundException('Клиент не найден');
        // Do not rename or change shared client records as a silent side-effect of booking.
        await tx.master.update({where:{id:masterId},data:{clients:{connect:{id:client.id}}}});
      } else {
        const name=dto.clientName?.trim();
        if (!name) throw new BadRequestException('Укажите имя клиента');
        client=await tx.client.create({data:{name,phone,telegramUsername,masters:{connect:{id:masterId}}}});
      }
      const amount=defaultAmount(ordered);
      let reference:string;
      do {reference=String(randomInt(1000000000,10000000000));}
      while(await tx.booking.findUnique({where:{reference},select:{id:true}}));
      return tx.booking.create({data:{
        reference,clientId:client.id,masterId,startTime,endTime,bufferMinutes,
        calendarColor:dto.calendarColor??null,
        status:endTime.getTime()<=Date.now()?BookingStatus.COMPLETED:BookingStatus.CONFIRMED,
        source:BookingSource.MASTER,comment:dto.comment?.trim()||null,
        actualAmount:amount,amountStatus:amount===null?BookingAmountStatus.UNSET:BookingAmountStatus.AUTO,
        bookingServices:{create:ordered.map((s,sortOrder)=>({serviceId:s.id,sortOrder,name:s.name,durationMinutes:s.durationMinutes,price:s.price,priceFrom:s.priceFrom,priceTo:s.priceTo,description:s.description}))},
      },include:DETAIL_INCLUDE});
    });
    return this.toDetail(booking);
  }

  async reschedule(masterId:number,key:string,dto:RescheduleBookingDto) {
    const result=await this.prisma.$transaction(async tx=>{
      await lockCalendar(tx, masterId);
      const b=await this.scopedBooking(tx,masterId,key);
      if(!ACTIVE.includes(b.status) || b.startTime.getTime()<Date.now() || b.paymentStatus===BookingPaymentStatus.AWAITING_TRANSFER)
        throw new BadRequestException('Нельзя перенести запись');
      const duration=(b.endTime.getTime()-b.startTime.getTime())/60000;
      const {startTime,endTime}=checkedInterval(dto.startTime,duration,b.master.timezone);
      if(startTime.getTime()<Date.now()+5000) throw new BadRequestException('Нельзя перенести на прошедшее время');
      await assertCalendarFree(tx,masterId,startTime,addMinutesUtc(endTime,b.bufferMinutes),b.id);
      return tx.booking.update({where:{id:b.id},data:{startTime,endTime,status:b.source===BookingSource.CLIENT?BookingStatus.AWAITING_CLIENT:BookingStatus.CONFIRMED},include:DETAIL_INCLUDE});
    });
    return this.toDetail(result);
  }

  async updateStatus(masterId:number,key:string,status:BookingStatus) {
    const result=await this.prisma.$transaction(async tx=>{
      await lockCalendar(tx,masterId);
      const b=await this.scopedBooking(tx,masterId,key);
      if(!transitions[b.status].includes(status) || (status===BookingStatus.CONFIRMED && b.paymentStatus===BookingPaymentStatus.AWAITING_TRANSFER))
        throw new BadRequestException('Недопустимый переход статуса');
      return tx.booking.update({where:{id:b.id},data:{status},include:DETAIL_INCLUDE});
    });
    return this.toDetail(result);
  }

  async updateAmount(masterId:number,key:string,dto:UpdateBookingAmountDto) {
    const result=await this.prisma.$transaction(async tx=>{
      await lockCalendar(tx,masterId);
      const b=await this.scopedBooking(tx,masterId,key);
      if(dto.resetToDefault!==true && dto.actualAmount===undefined) throw new BadRequestException('Укажите actualAmount или resetToDefault=true');
      const actualAmount=dto.resetToDefault===true?defaultAmount(b.bookingServices):dto.actualAmount===null?null:Math.round(dto.actualAmount!/100)*100;
      return tx.booking.update({where:{id:b.id},data:{actualAmount,amountStatus:actualAmount===null?BookingAmountStatus.UNSET:dto.resetToDefault===true?BookingAmountStatus.AUTO:BookingAmountStatus.MANUAL},include:DETAIL_INCLUDE});
    });
    return this.toDetail(result);
  }

  private async requireMaster(masterId: number) {
    const master = await this.prisma.master.findUnique({ where: { id: masterId } });
    if (!master || !master.isActive) throw new NotFoundException('Master not found');
    return master;
  }

  private toListItem(b: Prisma.BookingGetPayload<{ include: typeof DETAIL_INCLUDE }>) {
    const services = b.bookingServices.map((s) => this.toServiceDto(s));
    return {
      id: b.id,
      reference: b.reference,
      clientId: b.clientId,
      masterId: b.masterId,
      services,
      serviceId: services[0]?.serviceId,
      serviceName: services.map((s) => s.name).join(' + '),
      price: services.reduce((sum, s) => sum + s.price, 0),
      durationMinutes: (b.endTime.getTime()-b.startTime.getTime())/60000,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      comment: b.comment,
      ...this.paymentAndBookingFields(b),

      client: {
        id: b.client.id,
        name: b.client.name,
        phone: b.client.phone,
        telegramUsername: b.client.telegramUsername,
      },
    };
  }

  private toDetail(b: Prisma.BookingGetPayload<{ include: typeof DETAIL_INCLUDE }>) {
    const services = b.bookingServices.map((s) => this.toServiceDto(s));
    return {
      id: b.id,
      reference: b.reference,
      client: {
        id: b.client.id,
        name: b.client.name,
        telegramUsername: b.client.telegramUsername,
        username: b.client.username,
        phone: b.client.phone,
      },
      master: {
        id: b.master.id,
        name: b.master.name,
        slug: b.master.slug,
        avatarUrl: b.master.avatarUrl,
        timezone: b.master.timezone,
        currency: b.master.currency,
      },
      services,
      service: services[0],
      serviceId: services[0]?.serviceId,
      clientId: b.clientId,
      masterId: b.masterId,
      price: services.reduce((sum,s)=>sum+s.price,0),
      serviceName: services.map((s) => s.name).join(' + '),
      durationMinutes: (b.endTime.getTime()-b.startTime.getTime())/60000,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      comment: b.comment,
      ...this.paymentAndBookingFields(b),


    };
  }

  private paymentAndBookingFields(b:Prisma.BookingGetPayload<{include:typeof DETAIL_INCLUDE}>) {
    const lines=b.bookingServices;
    const min=lines.length && lines.every(s=>s.priceFrom!=null && s.priceFrom>0) ? lines.reduce((sum,s)=>sum+s.priceFrom!,0) : null;
    const max=lines.length && lines.every(s=>s.priceTo!=null && s.priceTo>0) ? lines.reduce((sum,s)=>sum+s.priceTo!,0) : null;
    return {
      priceFrom:min,priceTo:max,source:b.source,paymentStatus:b.paymentStatus,
      paymentDetailsSnapshot:null,paymentHintSnapshot:null,prepaidAmount:null,prepaymentBaseAmount:null,
      prepaymentPercent:null,clientMarkedPaidAt:null,paymentExpiresAt:null,
      actualAmount:b.actualAmount,amountStatus:b.amountStatus,amountDefault:defaultAmount(lines),
      confirmedPrepaidAmount:0,remainderAmount:b.actualAmount,prepaidExceedsAmount:false,
      createdAt:b.createdAt,images:[],hasReview:false,servicesCount:lines.length,reviewedCount:0,
      bufferMinutes:b.bufferMinutes,calendarColor:b.calendarColor,inviteLink:null,inviteSharedAt:null,clientJoinedAt:null,
    };
  }

  private toServiceDto(s: {
    id: number;
    serviceId: number;
    sortOrder: number;
    name: string;
    price: number;
    priceFrom: number | null;
    priceTo: number | null;
    durationMinutes: number;
    description: string | null;
  }) {
    return {
      id: s.id,
      serviceId: s.serviceId,
      sortOrder: s.sortOrder,
      name: s.name,
      price: s.price,
      priceFrom: s.priceFrom,
      priceTo: s.priceTo,
      durationMinutes: s.durationMinutes,
      description: s.description,
      hasReview: false,
    };
  }
}
