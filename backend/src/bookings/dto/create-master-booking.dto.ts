import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsISO8601, IsIn, IsInt, IsNotEmpty,
  IsOptional, IsPositive, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { normalizeServiceIds, IsSafeUserText } from '../../common/validation';

export class CreateMasterBookingDto {
  @ApiPropertyOptional({enum:['mint','sky','iris','rose','amber'],example:'mint',description:'Цвет в календаре'})
  @IsOptional() @IsIn(['mint','sky','iris','rose','amber'])
  calendarColor?: string;

  @ApiPropertyOptional({type:[Number],example:[2,4],minItems:1,maxItems:10,uniqueItems:true,description:'ID услуг в порядке оказания; либо serviceId'})
  @IsOptional() @Transform(({value}) => normalizeServiceIds(value))
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ArrayUnique() @IsInt({each:true}) @IsPositive({each:true}) @Max(2147483647,{each:true})
  serviceIds?: number[];

  @ApiPropertyOptional({type:Number,example:2,description:'Одна услуга (legacy), либо serviceIds'})
  @ValidateIf((o: CreateMasterBookingDto) => !o.serviceIds?.length || o.serviceId !== undefined)
  @IsInt() @IsPositive() @Max(2147483647)
  serviceId?: number;

  @ApiProperty({type:String,format:'date-time',example:'2027-01-15T12:00:00Z',description:'ISO-8601 с часовым поясом и точностью до минуты. Мастер может внести прошедший визит.'})
  @IsISO8601({strict:true,strictSeparator:true})
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/)
  startTime!: string;

  @ApiPropertyOptional({type:Number,minimum:5,maximum:480,example:90,description:'Длительность визита; по умолчанию сумма длительностей услуг'})
  @IsOptional() @IsInt() @Min(5) @Max(480)
  durationMinutes?: number;

  @ApiPropertyOptional({type:Number,minimum:0,maximum:1440,default:0,example:15,description:'Пауза после записи (минуты)'})
  @IsOptional() @IsInt() @Min(0) @Max(1440)
  bufferMinutes?: number;

  @ApiPropertyOptional({type:Number,minimum:1,example:1,description:'ID существующего клиента из базы мастера'})
  @IsOptional() @IsInt() @IsPositive() @Max(2147483647)
  clientId?: number;

  @ApiPropertyOptional({type:String,maxLength:100,example:'Анна',description:'Имя нового клиента; обязательно без clientId'})
  @ValidateIf((o:CreateMasterBookingDto) => o.clientId == null || o.clientName !== undefined)
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(100) @IsSafeUserText()
  clientName?: string;

  @ApiPropertyOptional({type:String,maxLength:32,example:'+79010000001'})
  @IsOptional() @IsString() @MaxLength(32)
  clientPhone?: string;

  @ApiPropertyOptional({type:String,maxLength:64,example:'anna_ivanova',description:'Telegram username без @'})
  @IsOptional() @IsString() @MaxLength(64) @Matches(/^[A-Za-z0-9_]{0,64}$/)
  clientTelegramUsername?: string;

  @ApiPropertyOptional({type:String,maxLength:1000,example:'Френч',description:'Комментарий мастера'})
  @IsOptional() @IsString() @MaxLength(1000) @IsSafeUserText()
  comment?: string;
}
