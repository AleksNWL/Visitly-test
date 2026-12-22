import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { MasterPayload } from '../interfaces/master-payload.interface';

export const CurrentMaster = createParamDecorator(
  (
    data: keyof MasterPayload | undefined,
    ctx: ExecutionContext,
  ): MasterPayload | MasterPayload[keyof MasterPayload] => {
    const request = ctx.switchToHttp().getRequest<Request & { master: MasterPayload }>();
    const master = request.master;
    return data ? master[data] : master;
  },
);
