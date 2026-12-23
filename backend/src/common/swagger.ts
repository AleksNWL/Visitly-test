import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiBadRequestResponse, ApiUnauthorizedResponse, ApiNotFoundResponse, ApiConflictResponse, ApiOkResponse, ApiCreatedResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';

const str=(example:string,nullable=false):SchemaObject=>({type:'string',example,nullable});
const num=(example:number,nullable=false):SchemaObject=>({type:'integer',example,nullable});
const flag=(example:boolean):SchemaObject=>({type:'boolean',example});
const date=(nullable=false):SchemaObject=>({type:'string',format:'date-time',example:'2027-01-15T12:00:00Z',nullable});
const list=(items:SchemaObject):SchemaObject=>({type:'array',items});
const obj=(properties:Record<string,SchemaObject>):SchemaObject=>({type:'object',properties,required:Object.keys(properties)});
const enumOf=(...values:string[]):SchemaObject=>({type:'string',enum:values,example:values[0]});
const status=enumOf('CONFIRMED','PENDING','CANCELLED','COMPLETED','DECLINED','AWAITING_CLIENT');
export const masterSchema=obj({id:num(1),name:str('Алина'),username:str('alina_nails',true),slug:str('alina-nails'),avatarUrl:str('https://example.test/avatar.png',true),description:str('Тестовый мастер',true),timezone:str('Europe/Moscow'),currency:str('RUB')});
const client=obj({id:num(1),name:str('Анна Иванова'),username:str('anna',true),telegramUsername:str('anna_ivanova',true),phone:str('+79010000001',true)});
export const clientListSchema=obj({...client.properties as Record<string,SchemaObject>,visitsCount:num(3),lastVisitAt:date(true)});
export const serviceSchema=obj({id:num(2),masterId:num(1),name:str('Маникюр с покрытием'),category:str('',true),price:num(250000),priceFrom:num(0,true),priceTo:num(0,true),durationMinutes:num(90),description:str('Маникюр + гель-лак',true),prepaymentMode:enumOf('INHERIT','DISABLED','PERCENT','FIXED'),prepaymentPercent:num(0,true),prepaymentAmount:num(0,true),rebookReminderEnabled:flag(false),rebookReminderDays:num(0,true),prepaymentRequired:flag(false),prepaidAmountResolved:num(0,true),prepaymentBaseAmount:num(250000),images:list(str('https://example.test/image.png')),createdAt:date(),updatedAt:date(),pinnedOnProfile:flag(false),pinnedAt:date(true)});
const line=obj({id:num(1),serviceId:num(2),sortOrder:num(0),name:str('Маникюр с покрытием'),durationMinutes:num(90),price:num(250000),priceFrom:num(0,true),priceTo:num(0,true),description:str('Маникюр + гель-лак',true),hasReview:flag(false)});
const paymentFields={priceFrom:num(0,true),priceTo:num(0,true),source:enumOf('MASTER','CLIENT'),paymentStatus:enumOf('NONE','AWAITING_TRANSFER','MARKED_PAID','CONFIRMED','REJECTED'),paymentDetailsSnapshot:str('',true),paymentHintSnapshot:str('',true),prepaidAmount:num(0,true),prepaymentBaseAmount:num(0,true),prepaymentPercent:num(0,true),clientMarkedPaidAt:date(true),paymentExpiresAt:date(true),actualAmount:num(250000,true),amountStatus:enumOf('AUTO','UNSET','MANUAL'),amountDefault:num(250000,true),confirmedPrepaidAmount:num(0),remainderAmount:num(250000,true),prepaidExceedsAmount:flag(false),createdAt:date(),images:list(str('https://example.test/image.png')),hasReview:flag(false),servicesCount:num(1),reviewedCount:num(0),bufferMinutes:num(0),calendarColor:str('mint',true),inviteLink:str('',true),inviteSharedAt:date(true),clientJoinedAt:date(true)};
const bookingFields={id:num(1),reference:str('1234567890'),clientId:num(1),masterId:num(1),services:list(line),serviceId:num(2),serviceName:str('Маникюр с покрытием'),price:num(250000),durationMinutes:num(90),startTime:date(),endTime:{...date(),example:'2027-01-15T13:30:00Z'},status,comment:str('Френч',true),...paymentFields};
export const bookingList=obj({...bookingFields,client:obj({id:num(1),name:str('Анна Иванова'),phone:str('+79010000001',true),telegramUsername:str('anna_ivanova',true)})});
export const bookingDetail=obj({...bookingFields,client,master:obj({id:num(1),name:str('Алина'),slug:str('alina-nails'),avatarUrl:str('',true),timezone:str('Europe/Moscow'),currency:str('RUB')}),service:line});
export const bookingsPage=obj({data:list(bookingList),nextCursor:num(20,true)});
export const clientDetailSchema=obj({...clientListSchema.properties as Record<string,SchemaObject>,completedCount:num(1),countedCount:num(1),unknownCurrencyCount:num(0),money:list(obj({currency:str('RUB'),totalMinor:num(250000),averageMinor:num(250000),visits:num(1)})),lastCompletedAt:date(true),nextVisitAt:date(true),bookings:list(obj({id:num(1),reference:str('1234567890'),startTime:date(),endTime:date(),status,serviceName:str('Маникюр'),actualAmount:num(250000,true),currency:str('RUB')}))});
export const slotSchema=list(obj({startTime:date(),endTime:{...date(),example:'2027-01-15T13:30:00Z'}}));
export const availabilitySchema=list(obj({date:{type:'string',format:'date',example:'2027-01-15'},count:num(12)}));
export const activeCountSchema=obj({count:num(3)});
export const liveSchema=obj({status:str('ok'),timestamp:date()});
export const readySchema=obj({status:str('ok'),database:str('up')});

const error=(statusCode:number,message:string,errorName:string):SchemaObject=>obj({statusCode:num(statusCode),message:{oneOf:[str(message),list(str(message))]},error:str(errorName)});
export function MasterApi(tag:string) {return applyDecorators(
  ApiTags(tag),ApiBearerAuth('master-jwt'),
  ApiUnauthorizedResponse({description:'JWT отсутствует, недействителен или не принадлежит активному мастеру',schema:error(401,'Missing access token','Unauthorized')}),
);}
export function RouteDoc(summary:string,schema:SchemaObject,opts:{description?:string,created?:boolean,badRequest?:boolean,notFound?:boolean,conflict?:boolean}={}) {
  const decorators=[ApiOperation({summary,description:opts.description}), opts.created?ApiCreatedResponse({schema}):ApiOkResponse({schema})];
  if(opts.badRequest)decorators.push(ApiBadRequestResponse({description:'Некорректные параметры, данные или состояние визита',schema:error(400,'Некорректные параметры','Bad Request')}));
  if(opts.notFound)decorators.push(ApiNotFoundResponse({description:'Сущность не найдена или принадлежит другому мастеру',schema:error(404,'Не найдено','Not Found')}));
  if(opts.conflict)decorators.push(ApiConflictResponse({description:'Время уже занято или конфликт клиента',schema:error(409,'Запрашиваемый слот уже занят','Conflict')}));
  return applyDecorators(...decorators);
}
export const asList=list;
export function MasterIdParam(name:string,description:string) {
  return ApiParam({name,type:Number,required:true,schema:{type:'integer',minimum:1},example:1,description});
}
export function BookingKeyParam() {
  return ApiParam({name:'id',type:String,example:'1234567890',description:'Числовой ID визита или 10-значный reference мастера'});
}
export function ServiceQueries() {
  return applyDecorators(ApiQuery({name:'serviceIds',required:false,type:String,example:'2,4',description:'ID услуг через запятую (1–10); можно также повторять serviceIds'}),ApiQuery({name:'serviceId',required:false,type:Number,example:2,description:'Legacy: одна услуга; либо serviceIds'}));
}
export function DateQuery(name:string,required=true) {return ApiQuery({name,required,schema:{type:'string',format:'date',example:'2027-01-15'},description:'YYYY-MM-DD в часовом поясе мастера'});}
export function BookingsQueries() {
  return applyDecorators(DateQuery('from',false),DateQuery('to',false),
    ApiQuery({name:'order',required:false,enum:['asc','desc'],example:'asc',description:'Порядок по началу визита'}),
    ApiQuery({name:'cursor',required:false,schema:{type:'integer',minimum:1},description:'nextCursor предыдущей страницы'}),
    ApiQuery({name:'limit',required:false,schema:{type:'integer',minimum:1,maximum:500,default:20}}));
}
