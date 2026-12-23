import { IsEnum, IsISO8601, IsBoolean, IsInt, IsOptional, Matches, Min, Max } from 'class-validator';
import { BookingStatus } from '@prisma/client';
export class RescheduleBookingDto {
  @IsISO8601({strict:true,strictSeparator:true})
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/)
  startTime!: string;
}
export class UpdateBookingDto {
  @IsEnum(BookingStatus)
  status!:BookingStatus;
}
export class UpdateBookingAmountDto {
  @IsOptional() @IsInt() @Min(0) @Max(2147483600)
  actualAmount?: number | null;
  @IsOptional() @IsBoolean()
  resetToDefault?:boolean;
}
