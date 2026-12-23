import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GetMasterBookableQueryDto, GetMasterBookableAvailabilityQueryDto } from './dto/get-master-bookable-query.dto';
import { addDaysYmd, addMinutesUtc, DAY_MINUTES, inclusiveDayCount, localMinutes, SLOT_STEP, validYmd, ymdInZone, zonedLocalToUtc } from '../common/time';
import { loadBusy } from '../bookings/calendar';

@Injectable()
export class SlotsService {
  constructor(private readonly prisma: PrismaService) {}

  async findMasterSmartBookable(masterId: number, query: GetMasterBookableQueryDto) {
    if (!validYmd(query.date)) throw new BadRequestException('Некорректная дата YYYY-MM-DD');
    const {master,duration}=await this.resolveContext(masterId,query);
    const busy=await loadBusy(this.prisma,masterId,
      zonedLocalToUtc(query.date,0,master.timezone),
      zonedLocalToUtc(query.date,DAY_MINUTES,master.timezone));
    return this.daySlots(query.date,master.timezone,duration,busy, Date.now());
  }

  async findMasterSmartBookableAvailability(masterId:number,query:GetMasterBookableAvailabilityQueryDto) {
    const {from,to}=query;
    if (!validYmd(from)||!validYmd(to)||inclusiveDayCount(from,to)<1||inclusiveDayCount(from,to)>62)
      throw new BadRequestException('Некорректный диапазон from/to: от 1 до 62 дней');
    const {master,duration}=await this.resolveContext(masterId,query);
    const busy=await loadBusy(this.prisma,masterId,zonedLocalToUtc(from,0,master.timezone),zonedLocalToUtc(to,DAY_MINUTES,master.timezone));
    const result:{date:string,count:number}[]=[];
    const now=Date.now();
    for(let date=from;date<=to;date=addDaysYmd(date,1)) {
      const count=this.daySlots(date,master.timezone,duration,busy,now).length;
      if(count) result.push({date,count});
    }
    return result;
  }

  private async resolveContext(masterId:number,query:{serviceId?:number,serviceIds?:number[]}) {
    const master=await this.prisma.master.findFirst({where:{id:masterId,isActive:true},select:{id:true,timezone:true}});
    if(!master)throw new NotFoundException('Master not found');
    const ids=query.serviceIds?.length?query.serviceIds:query.serviceId?[query.serviceId]:[];
    if(!ids.length || (query.serviceId!==undefined && query.serviceIds?.length && (query.serviceIds.length!==1||query.serviceIds[0]!==query.serviceId)))
      throw new BadRequestException('Укажите serviceIds или одну serviceId');
    const services=await this.prisma.service.findMany({where:{id:{in:ids},masterId,deletedAt:null},select:{durationMinutes:true}});
    if(services.length!==ids.length)throw new NotFoundException('Service not found');
    const duration=services.reduce((sum,s)=>sum+s.durationMinutes,0);
    if(duration<5||duration>480)throw new BadRequestException('Длительность визита от 5 до 480 минут');
    return {master,duration};
  }

  private daySlots(date:string,timezone:string,duration:number,busy:Array<{start:Date,end:Date}>,now:number) {
    const endOfDay=zonedLocalToUtc(date,DAY_MINUTES,timezone);
    const results:Array<{startTime:string,endTime:string}>=[];
    const unique=new Set<number>();
    for(let minute=0;minute<DAY_MINUTES;minute+=SLOT_STEP) {
      const start=zonedLocalToUtc(date,minute,timezone);
      // Do not advertise times skipped by daylight-saving transitions.
      if(start.getTime()<=now+5000 || localMinutes(start,timezone)!==minute ||
          ymdInZone(start,timezone)!==date || unique.has(start.getTime()))continue;
      unique.add(start.getTime());
      const end=addMinutesUtc(start,duration);
      if(end > endOfDay || busy.some(b=>b.start<end && b.end>start))continue;
      results.push({startTime:start.toISOString(),endTime:end.toISOString()});
    }
    return results.sort((a,b)=>a.startTime.localeCompare(b.startTime));
  }
}
