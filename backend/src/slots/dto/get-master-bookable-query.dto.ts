import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsPositive,
  ValidateIf,
} from 'class-validator';

function normalizeServiceIds(value: unknown, obj: Record<string, unknown>): number[] | undefined {
  if (Array.isArray(value)) {
    return value.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return [value];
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

export class GetMasterBookableQueryDto {
  @IsOptional()
  @Transform(({ value, obj }) => normalizeServiceIds(value, obj as Record<string, unknown>))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  @IsPositive({ each: true })
  serviceIds?: number[];

  @ValidateIf((o: GetMasterBookableQueryDto) => !(Array.isArray(o.serviceIds) && o.serviceIds.length > 0))
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  serviceId?: number;

  @IsDateString()
  date!: string;
}
