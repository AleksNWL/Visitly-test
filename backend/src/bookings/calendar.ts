import { Prisma, BookingStatus } from '@prisma/client';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { addMinutesUtc } from '../common/time';

export const ACTIVE: BookingStatus[] = [BookingStatus.PENDING, BookingStatus.CONFIRMED, BookingStatus.AWAITING_CLIENT];

// All calendar writers serialize per master, even across API replicas. Parameterized SQL, never user SQL.
export async function lockCalendar(tx: Prisma.TransactionClient, masterId:number) {
  const rows = await tx.$queryRaw<{id:number}[]>`SELECT id FROM "Master" WHERE id = ${masterId} AND "isActive" = true FOR UPDATE`;
  if (!rows.length) throw new NotFoundException('Master not found');
}

export async function loadBusy(db: Prisma.TransactionClient, masterId:number, start:Date, end:Date, excludeId?:number, includeCompleted=false) {
  const bookings = await db.booking.findMany({
    where:{masterId, ...(excludeId === undefined ? {} : {id:{not:excludeId}}),
      status:{in:[...ACTIVE,BookingStatus.COMPLETED]}, startTime:{lt:end},
      endTime:{gt:addMinutesUtc(start,-1440)}},
    select:{startTime:true,endTime:true,bufferMinutes:true,status:true},
  });
  return bookings.filter(b=> includeCompleted || b.status !== BookingStatus.COMPLETED || b.bufferMinutes > 0)
    .map(b=>({ start: b.status === BookingStatus.COMPLETED && !includeCompleted ? b.endTime : b.startTime,
      end: addMinutesUtc(b.endTime,b.bufferMinutes)}))
    .filter(b=>b.start < end && b.end > start && b.end > b.start);
}
export async function assertCalendarFree(tx: Prisma.TransactionClient, masterId:number, start:Date, end:Date, excludeId?:number) {
  const busy = await loadBusy(tx,masterId,start,end,excludeId,start.getTime() <= Date.now());
  if (busy.length) throw new ConflictException('Запрашиваемый слот уже занят');
}
