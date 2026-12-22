import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GetMasterBookableQueryDto } from './dto/get-master-bookable-query.dto';
import {
  addMinutesUtc,
  bookableStarts,
  DAY_MINUTES,
  zonedLocalToUtc,
} from '../common/time';

const ACTIVE: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.AWAITING_CLIENT,
];

@Injectable()
export class SlotsService {
  constructor(private readonly prisma: PrismaService) {}

  async findMasterSmartBookable(masterId: number, query: GetMasterBookableQueryDto) {
    const master = await this.prisma.master.findUnique({
      where: { id: masterId },
      select: { id: true, timezone: true, isActive: true },
    });
    if (!master || !master.isActive) throw new NotFoundException('Master not found');

    const serviceIds = query.serviceIds?.length
      ? query.serviceIds
      : query.serviceId
        ? [query.serviceId]
        : [];
    if (!serviceIds.length) throw new BadRequestException('Укажите serviceIds');

    const services = await this.prisma.service.findMany({
      where: { id: { in: serviceIds }, masterId, deletedAt: null },
    });
    if (services.length !== serviceIds.length) throw new NotFoundException('Service not found');
    const durationMinutes = services.reduce((sum, s) => sum + s.durationMinutes, 0);

    const dayStart = zonedLocalToUtc(query.date, 0, master.timezone);
    const dayEnd = zonedLocalToUtc(query.date, DAY_MINUTES, master.timezone);
    const bookings = await this.prisma.booking.findMany({
      where: {
        masterId,
        status: { in: ACTIVE },
        startTime: { lt: dayEnd },
        endTime: { gt: dayStart },
      },
      select: { startTime: true, endTime: true },
    });

    const busy = bookings.map((b) => {
      const startMin = Math.max(0, Math.round((b.startTime.getTime() - dayStart.getTime()) / 60000));
      const endMin = Math.min(DAY_MINUTES, Math.round((b.endTime.getTime() - dayStart.getTime()) / 60000));
      return { start: startMin, end: endMin };
    }).filter((iv) => iv.end > iv.start);

    const now = Date.now();
    return bookableStarts(busy, durationMinutes)
      .map((minutes) => {
        const start = zonedLocalToUtc(query.date, minutes, master.timezone);
        return {
          startTime: start.toISOString(),
          endTime: addMinutesUtc(start, durationMinutes).toISOString(),
        };
      })
      .filter((slot) => new Date(slot.startTime).getTime() > now);
  }
}
