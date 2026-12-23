import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsInt, IsOptional,
  IsPositive, Matches, Max, ValidateIf } from 'class-validator';
import { normalizeServiceIds } from '../../common/validation';

class ServiceQueryDto {
  @IsOptional() @Transform(({value}) => normalizeServiceIds(value))
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ArrayUnique() @IsInt({each:true}) @IsPositive({each:true}) @Max(2147483647,{each:true})
  serviceIds?: number[];

  @ValidateIf((o: ServiceQueryDto) => !o.serviceIds?.length || o.serviceId !== undefined)
  @Type(() => Number) @IsInt() @IsPositive() @Max(2147483647)
  serviceId?: number;
}
export class GetMasterBookableQueryDto extends ServiceQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
}
export class GetMasterBookableAvailabilityQueryDto extends ServiceQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to!: string;
}
