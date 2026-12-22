import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

function normalizeServiceIds(value: unknown, obj: Record<string, unknown>): number[] | undefined {
  if (Array.isArray(value)) {
    return value.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(',')
      .map((v) => Number(v.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
  }
  if (obj.serviceId != null) {
    const n = Number(obj.serviceId);
    if (Number.isInteger(n) && n > 0) return [n];
  }
  return undefined;
}

export class CreateMasterBookingDto {
  @IsOptional()
  @Transform(({ value, obj }) => normalizeServiceIds(value, obj as Record<string, unknown>))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  @IsPositive({ each: true })
  serviceIds?: number[];

  @ValidateIf((o: CreateMasterBookingDto) => !o.serviceIds?.length)
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  serviceId?: number;

  @IsDateString()
  startTime!: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  clientId?: number;

  @ValidateIf((o: CreateMasterBookingDto) => o.clientId == null)
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(100)
  clientName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  clientPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientTelegramUsername?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
