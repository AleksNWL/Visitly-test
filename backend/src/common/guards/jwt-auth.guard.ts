import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { MasterPayload } from '../interfaces/master-payload.interface';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { master?: MasterPayload }>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Missing access token');

    let payload: MasterPayload;
    try {
      payload = this.jwt.verify<MasterPayload>(token, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (!payload || !Number.isSafeInteger(payload.sub) || payload.sub <= 0 || payload.sub > 2147483647 ||
        !Number.isSafeInteger(payload.userId) || payload.userId <= 0 || payload.userId > 2147483647 ||
        (payload.epoch !== undefined && (!Number.isSafeInteger(payload.epoch) || payload.epoch < 0))) {
      throw new UnauthorizedException('Invalid access token claims');
    }
    const master = await this.prisma.master.findFirst({
      where: { id: payload.sub, userId: payload.userId, isActive: true },
      select: { slug: true, user: { select: { authEpoch: true } } },
    });
    if (!master?.user || (payload.epoch ?? 0) !== master.user.authEpoch) {
      throw new UnauthorizedException('Сессия истекла. Войдите снова');
    }

    request.master = payload;
    return true;
  }
}
