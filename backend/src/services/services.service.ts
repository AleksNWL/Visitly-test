import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(masterId: number) {
    const rows = await this.prisma.service.findMany({
      where: { masterId, deletedAt: null },
      orderBy: { id: 'asc' },
    });
    return rows.map((s) => this.toDto(s));
  }

  async findOne(masterId: number, id: number) {
    if(!Number.isInteger(id)||id<1||id>2147483647) throw new BadRequestException('Некорректный ID услуги');
    const service = await this.prisma.service.findFirst({
      where: { id, masterId, deletedAt: null },
    });
    if (!service) throw new NotFoundException('Услуга не найдена');
    return this.toDto(service);
  }

  private toDto(s: {
    id: number;
    masterId: number;
    name: string;
    price: number;
    priceFrom: number | null;
    priceTo: number | null;
    durationMinutes: number;
    description: string | null;
    prepaymentMode: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: s.id,
      masterId: s.masterId,
      name: s.name,
      category: null,
      price: s.price,
      priceFrom: s.priceFrom,
      priceTo: s.priceTo,
      durationMinutes: s.durationMinutes,
      description: s.description,
      prepaymentMode: s.prepaymentMode,
      prepaymentPercent: null,
      prepaymentAmount: null,
      rebookReminderEnabled: false,
      rebookReminderDays: null,
      prepaymentRequired: false,
      prepaidAmountResolved: null,
      prepaymentBaseAmount: s.price,
      images: [],
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      pinnedOnProfile: false,
      pinnedAt: null,
    };
  }
}
