import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingAmountStatus, BookingSource, BookingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMasterBookingDto } from './dto/create-master-booking.dto';
import { BookingsPageQueryDto } from './dto/bookings-page-query.dto';
import {
  addMinutesUtc,
  DAY_MINUTES,
  localMinutes,
  SLOT_STEP,
  ymdInZone,
  zonedLocalToUtc,
} from '../common/time';

const ACTIVE: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.AWAITING_CLIENT,
];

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
    if (query.from && query.to) {
      where.startTime = {
        gte: zonedLocalToUtc(query.from, 0, master.timezone),
        lt: zonedLocalToUtc(query.to, DAY_MINUTES, master.timezone),
      };
    }
    const order = query.order ?? 'desc';
    const take = query.limit ?? 20;
    const rows = await this.prisma.booking.findMany({
      where,
      include: DETAIL_INCLUDE,
      orderBy: { startTime: order },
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

  async findById(masterId: number, id: number) {
    const booking = await this.prisma.booking.findFirst({
      where: { id, masterId },
      include: DETAIL_INCLUDE,
    });
    if (!booking) throw new NotFoundException('Бронирование не найдено');
    return this.toDetail(booking);
  }

  async createByMaster(masterId: number, dto: CreateMasterBookingDto) {
    const master = await this.requireMaster(masterId);
    const serviceIds = dto.serviceIds?.length ? dto.serviceIds : dto.serviceId ? [dto.serviceId] : [];
    if (!serviceIds.length) throw new BadRequestException('Укажите услугу');

    const services = await this.prisma.service.findMany({
      where: { id: { in: serviceIds }, masterId, deletedAt: null },
    });
    if (services.length !== serviceIds.length) throw new NotFoundException('Service not found');
    const byId = new Map(services.map((s) => [s.id, s]));
    const ordered = serviceIds.map((id) => byId.get(id)!);
    const durationMinutes = ordered.reduce((sum, s) => sum + s.durationMinutes, 0);

    const startTime = new Date(dto.startTime);
    if (Number.isNaN(startTime.getTime())) throw new BadRequestException('Некорректный startTime');
    if (
      startTime.getUTCSeconds() !== 0 ||
      startTime.getUTCMilliseconds() !== 0 ||
      localMinutes(startTime, master.timezone) % SLOT_STEP !== 0
    ) {
      throw new BadRequestException(`startTime must fall on a ${SLOT_STEP}-minute boundary in the master's timezone`);
    }

    const endTime = addMinutesUtc(startTime, durationMinutes);
    const dateStr = ymdInZone(startTime, master.timezone);
    const endDateStr = ymdInZone(endTime, master.timezone);
    if (endDateStr !== dateStr && !(localMinutes(endTime, master.timezone) === 0 && endTime.getTime() === zonedLocalToUtc(dateStr, DAY_MINUTES, master.timezone).getTime())) {
      throw new BadRequestException('Запись должна укладываться в один календарный день');
    }
    if (startTime.getTime() < Date.now() + 5000) {
      throw new BadRequestException('Нельзя записаться на время, которое уже прошло');
    }

    const booking = await this.prisma.$transaction(async (tx) => {
      const overlap = await tx.booking.findFirst({
        where: {
          masterId,
          status: { in: ACTIVE },
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
      });
      if (overlap) throw new ConflictException('Запрашиваемый слот уже занят');

      let client;
      if (dto.clientId != null) {
        client = await tx.client.findFirst({
          where: {
            id: dto.clientId,
            OR: [{ bookings: { some: { masterId } } }, { masters: { some: { id: masterId } } }],
          },
        });
        if (!client) throw new NotFoundException('Клиент не найден');
        await tx.master.update({
          where: { id: masterId },
          data: { clients: { connect: { id: client.id } } },
        });
      } else {
        const clientName = dto.clientName?.trim() ?? '';
        if (!clientName) throw new BadRequestException('Укажите имя клиента');
        client = await tx.client.create({
          data: {
            name: clientName,
            phone: dto.clientPhone?.trim() || null,
            telegramUsername: dto.clientTelegramUsername?.trim() || null,
          },
        });
        await tx.master.update({
          where: { id: masterId },
          data: { clients: { connect: { id: client.id } } },
        });
      }

      const priceSum = ordered.reduce((sum, s) => sum + s.price, 0);
      return tx.booking.create({
        data: {
          reference: String(Math.floor(1_000_000_000 + Math.random() * 9_000_000_000)),
          clientId: client.id,
          masterId,
          startTime,
          endTime,
          status: BookingStatus.CONFIRMED,
          source: BookingSource.MASTER,
          comment: dto.comment?.trim() || null,
          actualAmount: priceSum,
          amountStatus: BookingAmountStatus.AUTO,
          bookingServices: {
            create: ordered.map((service, index) => ({
              serviceId: service.id,
              sortOrder: index,
              name: service.name,
              durationMinutes: service.durationMinutes,
              price: service.price,
              priceFrom: service.priceFrom,
              priceTo: service.priceTo,
              description: service.description,
            })),
          },
        },
        include: DETAIL_INCLUDE,
      });
    });

    return this.toDetail(booking);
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
      durationMinutes: services.reduce((sum, s) => sum + s.durationMinutes, 0),
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      comment: b.comment,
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
      serviceName: services.map((s) => s.name).join(' + '),
      durationMinutes: services.reduce((sum, s) => sum + s.durationMinutes, 0),
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      source: b.source,
      comment: b.comment,
      paymentStatus: b.paymentStatus,
      actualAmount: b.actualAmount,
      amountStatus: b.amountStatus,
      createdAt: b.createdAt,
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
