import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MastersService {
  constructor(private readonly prisma: PrismaService) {}

  async findMe(masterId: number) {
    const master = await this.prisma.master.findUnique({ where: { id: masterId } });
    if (!master || !master.isActive) throw new NotFoundException('Профиль мастера не найден');
    return {
      id: master.id,
      name: master.name,
      username: master.username,
      slug: master.slug,
      avatarUrl: master.avatarUrl,
      description: master.description,
      timezone: master.timezone,
      currency: master.currency,
    };
  }
}
