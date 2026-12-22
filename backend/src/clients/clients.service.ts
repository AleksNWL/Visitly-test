import { Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const VISIT_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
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
    const list = await this.listForMaster(masterId);
    const item = list.find((c) => c.id === clientId);
    if (!item) throw new NotFoundException('Клиент не найден');

    const bookings = await this.prisma.booking.findMany({
      where: { masterId, clientId },
      orderBy: { startTime: 'desc' },
      take: 20,
      include: { bookingServices: { orderBy: { sortOrder: 'asc' } } },
    });

    return {
      ...item,
      bookings: bookings.map((b) => ({
        id: b.id,
        reference: b.reference,
        startTime: b.startTime,
        endTime: b.endTime,
        status: b.status,
        serviceName: b.bookingServices.map((s) => s.name).join(' + '),
      })),
    };
  }
}
