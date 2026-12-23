import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const VISIT_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.AWAITING_CLIENT,
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
];

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForMaster(masterId: number) {
    const clients = await this.prisma.client.findMany({
      where: {
        OR: [{ bookings: { some: { masterId } } }, { masters: { some: { id: masterId } } }],
      },
      select: {
        id: true,
        name: true,
        username: true,
        telegramUsername: true,
        phone: true,
        bookings: {
          where: { masterId, status: { in: VISIT_STATUSES } },
          orderBy: { startTime: 'desc' },
          take: 1,
          select: { startTime: true },
        },
        _count: {
          select: { bookings: { where: { masterId, status: { in: VISIT_STATUSES } } } },
        },
      },
      orderBy: { name: 'asc' },
    });

    return clients.map((c) => ({
      id: c.id,
      name: c.name,
      username: c.username,
      telegramUsername: c.telegramUsername,
      phone: c.phone,
      visitsCount: c._count.bookings,
      lastVisitAt: c.bookings[0]?.startTime ?? null,
    }));
  }

  async getForMaster(masterId: number, clientId: number) {
    if(!Number.isInteger(clientId)||clientId<1||clientId>2147483647) throw new BadRequestException('Некорректный ID клиента');
    const client=await this.prisma.client.findFirst({where:{id:clientId,OR:[{bookings:{some:{masterId}}},{masters:{some:{id:masterId}}}]},
      select:{id:true,name:true,username:true,telegramUsername:true,phone:true}});
    if(!client) throw new NotFoundException('Клиент не найден');
    const scope={masterId,clientId};
    const completed={...scope,status:BookingStatus.COMPLETED};
    const [stats,completedCount,amounts,lastCompleted,nextVisit,master,bookings]=await Promise.all([
      this.prisma.booking.aggregate({where:{...scope,status:{in:VISIT_STATUSES}},_count:{_all:true},_max:{startTime:true}}),
      this.prisma.booking.count({where:completed}),
      this.prisma.booking.aggregate({where:{...completed,actualAmount:{not:null},amountStatus:{not:'UNSET'}},_sum:{actualAmount:true},_avg:{actualAmount:true},_count:{_all:true}}),
      this.prisma.booking.findFirst({where:completed,orderBy:{startTime:'desc'},select:{startTime:true}}),
      this.prisma.booking.findFirst({where:{...scope,status:{in:[BookingStatus.PENDING,BookingStatus.CONFIRMED,BookingStatus.AWAITING_CLIENT]},startTime:{gte:new Date()}},orderBy:{startTime:'asc'},select:{startTime:true}}),
      this.prisma.master.findUniqueOrThrow({where:{id:masterId},select:{currency:true}}),
      this.prisma.booking.findMany({where:scope,orderBy:[{startTime:'desc'},{id:'desc'}],take:50,include:{bookingServices:{orderBy:{sortOrder:'asc'}}}})
    ]);
    const money=amounts._sum.actualAmount!=null&&amounts._avg.actualAmount!=null?[{currency:master.currency,totalMinor:amounts._sum.actualAmount,averageMinor:Math.round(amounts._avg.actualAmount),visits:amounts._count._all}]:[];
    return {...client,visitsCount:stats._count._all,lastVisitAt:stats._max.startTime,completedCount,countedCount:amounts._count._all,unknownCurrencyCount:0,money,
      lastCompletedAt:lastCompleted?.startTime??null,nextVisitAt:nextVisit?.startTime??null,
      bookings:bookings.map(b=>({id:b.id,reference:b.reference,startTime:b.startTime,endTime:b.endTime,status:b.status,serviceName:b.bookingServices.map(s=>s.name).join(' + '),actualAmount:b.actualAmount,currency:master.currency}))};
  }
}
