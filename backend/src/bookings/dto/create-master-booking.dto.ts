import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsISO8601, IsIn, IsInt, IsNotEmpty,
  IsOptional, IsPositive, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { normalizeServiceIds, IsSafeUserText } from '../../common/validation';

export class CreateMasterBookingDto {
  @IsOptional() @IsIn(['mint','sky','iris','rose','amber'])
  calendarColor?: string;

  @IsOptional() @Transform(({value}) => normalizeServiceIds(value))
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ArrayUnique() @IsInt({each:true}) @IsPositive({each:true}) @Max(2147483647,{each:true})
  serviceIds?: number[];

  @ValidateIf((o: CreateMasterBookingDto) => !o.serviceIds?.length || o.serviceId !== undefined)
  @IsInt() @IsPositive() @Max(2147483647)
  serviceId?: number;

  @IsISO8601({strict:true,strictSeparator:true})
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/)
  startTime!: string;

  @IsOptional() @IsInt() @Min(5) @Max(480)
  durationMinutes?: number;

  @IsOptional() @IsInt() @Min(0) @Max(1440)
  bufferMinutes?: number;

  @IsOptional() @IsInt() @IsPositive() @Max(2147483647)
  clientId?: number;

  @ValidateIf((o:CreateMasterBookingDto) => o.clientId == null || o.clientName !== undefined)
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(100) @IsSafeUserText()
  clientName?: string;

  @IsOptional() @IsString() @MaxLength(32)
  clientPhone?: string;

  @IsOptional() @IsString() @MaxLength(64) @Matches(/^[A-Za-z0-9_]{0,64}$/)
  clientTelegramUsername?: string;

  @IsOptional() @IsString() @MaxLength(1000) @IsSafeUserText()
  comment?: string;
}
