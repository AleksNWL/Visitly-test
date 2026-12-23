import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsBoolean, IsInt, IsOptional, Matches, Min, Max } from 'class-validator';
import { BookingStatus } from '@prisma/client';
export class RescheduleBookingDto {
  @ApiProperty({type:String,format:'date-time',example:'2027-01-15T13:00:00Z',description:'Новое будущее время визита, с точностью до минуты'})
  @IsISO8601({strict:true,strictSeparator:true})
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/)
  startTime!: string;
}
export class UpdateBookingDto {
  @ApiProperty({enum:BookingStatus,example:BookingStatus.CANCELLED,description:'Допустимый переход зависит от текущего статуса визита'})
  @IsEnum(BookingStatus)
  status!:BookingStatus;
}
export class UpdateBookingAmountDto {
  @ApiPropertyOptional({type:Number,nullable:true,minimum:0,maximum:2147483600,example:250000,description:'Сумма в копейках, null сбрасывает её'})
  @IsOptional() @IsInt() @Min(0) @Max(2147483600)
  actualAmount?: number | null;
  @ApiPropertyOptional({type:Boolean,default:false,example:true,description:'Пересчитать сумму из снимка услуг'})
  @IsOptional() @IsBoolean()
  resetToDefault?:boolean;
}
