/**
 * Isolated test API integration tests. Run only against Visitly-test:
 * node backend/tests/http-smoke.mjs
 * Optional env: VISITLY_TEST_URL=http://127.0.0.1:3301, VISITLY_TEST_TOKEN_1/2.
 * Uses synthetic clients and cancels created future visits. No credentials printed.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const base=(process.env.VISITLY_TEST_URL??'http://127.0.0.1:3301').replace(/\/$/,'');
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw Error('Run only against the isolated local mock!');
function token(id){
  return process.env['VISITLY_TEST_TOKEN_'+id] || execFileSync('docker',['compose','exec','-T','backend','node','/app/scripts/print-token.js',String(id)],{encoding:'utf8'}).trim();
}
const t1=token(1),t2=token(2);
let passed=0;
async function request(path,{method='GET',body,bearer=t1}={}){
  const res=await fetch(base+path,{method,headers:{...(bearer?{Authorization:'Bearer '+bearer}:{}),...(body===undefined?{}:{'content-type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
  const data=await res.json();
  return {status:res.status,data};
}
async function check(path,status,opts,validate){
  const r=await request(path,opts);
  assert.equal(r.status,status,`${opts?.method??'GET'} ${path}: ${JSON.stringify(r.data)}`);
  if(validate)validate(r.data);
  console.log('PASS',opts?.method??'GET',path,status);
  passed++;
  return r.data;
}
const p='/api/v1';
const created=[];
const post=(body,bearer=t1)=>({method:'POST',body,bearer});
const patch=(body,bearer=t1)=>({method:'PATCH',body,bearer});
const day=(days)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
const stamp=(date,hhmm)=>new Date(date+'T'+hhmm+':00+03:00').toISOString();
const date=day(20+Math.floor(Math.random()*250));
const start=stamp(date,'10:10');
const payload={serviceIds:[2,4],clientId:1,startTime:start,durationMinutes:70,bufferMinutes:20,calendarColor:'mint'};
try{
  await check('/api/health/live',200,{bearer:null});
  await check('/api/health/ready',200,{bearer:null},d=>assert.equal(d.database,'up'));
  await check(p+'/masters/me',401,{bearer:null});
  await check(p+'/masters/me',401,{bearer:'not-a-token'});
  await check(p+'/masters/me',401,{bearer:t1.slice(0,-10)+'aaaaaaaaaa'});
  // Sign malformed, expired or cross-user claims in the isolated test container, without reading the secret.
  if(!process.env.VISITLY_TEST_TOKEN_1){
    const forge=(claims,expiry='60s')=>execFileSync('docker',['compose','exec','-T','backend','node','-e',
      'process.stdout.write(require("jsonwebtoken").sign(JSON.parse(process.argv[1]),process.env.JWT_SECRET,{expiresIn:process.argv[2]}))',
      JSON.stringify(claims),expiry],{encoding:'utf8'}).trim();
    await check(p+'/masters/me',401,{bearer:forge({sub:2,userId:1,epoch:0})});
    await check(p+'/masters/me',401,{bearer:forge({sub:'1',userId:1,epoch:0})});
    await check(p+'/masters/me',401,{bearer:forge({sub:1,userId:1,epoch:1})});
    await check(p+'/masters/me',401,{bearer:forge({sub:1,userId:1,epoch:0},'-1s')});
  }
  await check(p+'/masters/me',200,{},d=>{assert.equal(d.id,1);assert.equal(d.slug,'alina-nails');assert.equal(d.description,'Маникюр и покрытие, тестовый мастер P0');assert.equal(d.timezone,'Europe/Moscow')});
  await check(p+'/masters/me',200,{bearer:t2},d=>{assert.equal(d.id,2);assert.equal(d.slug,'marina-brows');assert.equal(d.description,'Независимый тестовый мастер для проверки разграничения данных')});
  await check(p+'/services',200,{},d=>{assert(d.length>=5);assert(d.every(s=>s.masterId===1))});
  await check(p+'/services',200,{bearer:t2},d=>{assert(d.length>=1);assert(d.every(s=>s.masterId===2))});
  await check(p+'/services/6',404);
  await check(p+'/services/1',404,{bearer:t2});
  await check(p+'/clients',200,{},d=>assert(!d.some(c=>c.id===8)));
  await check(p+'/clients/8',404);
  await check(p+'/clients/1',404,{bearer:t2});
  await check(p+'/clients/1',200,{},d=>assert.equal(d.id,1));
  await check(p+'/slots/master/bookable?date=2026-02-30&serviceId=1',400);
  await check(p+'/slots/master/bookable?date=2026-02-03T00:00:00Z&serviceId=1',400);
  await check(p+'/slots/master/bookable?date='+date+'&serviceIds=1,nope',400);
  await check(p+'/slots/master/bookable?date='+date+'&serviceIds=1,1',400);
  await check(p+'/slots/master/bookable?date='+date+'&serviceId=6',404);
  const qs=p+'/slots/master/bookable?date='+date+'&serviceIds=2,4';
  await check(qs,200,{},d=>assert(d.every(s=>Date.parse(s.endTime)-Date.parse(s.startTime)===120*60000)));
  await check(p+'/slots/master/bookable-availability?from='+date+'&to='+date+'&serviceIds=2,4',200,{},d=>assert(d.some(v=>v.date===date&&v.count>0)));
  await check(p+'/slots/master/bookable-availability?from=2025-01-01&to=2025-12-31&serviceId=1',400);
  await check(p+'/bookings?from='+date,400);
  await check(p+'/bookings?from=2026-02-30&to=2026-03-01',400);
  await check(p+'/bookings?from=2026-01-01&to=2026-12-31',400);
  await check(p+'/bookings/master',400,post({...payload,startTime:date}));
  await check(p+'/bookings/master',400,post({...payload,startTime:date+'T12:00:00'}));
  await check(p+'/bookings/master',400,post({...payload,serviceIds:[2,'nope']}));
  await check(p+'/bookings/master',400,post({...payload,serviceIds:[2,2]}));
  await check(p+'/bookings/master',400,post({...payload,masterId:2}));
  await check(p+'/bookings/master',400,post({...payload,comment:'<script>bad</script>'}));
  await check(p+'/bookings/master',400,post({...payload,clientId:undefined,clientName:'   '}));
  await check(p+'/bookings/active-count',200,{},d=>assert(Number.isInteger(d.count)));
  await check(p+'/clients/1',200,{},d=>{assert(Array.isArray(d.money));assert(Number.isInteger(d.completedCount))});
  await check(p+'/bookings/master',404,post({...payload,serviceIds:[6]}));
  await check(p+'/bookings/master',404,post({...payload,clientId:8}));
  const booked=await check(p+'/bookings/master',201,post(payload),d=>{
    assert.equal(d.status,'CONFIRMED'); assert.equal(d.source,'MASTER'); assert.equal(d.durationMinutes,70);
    assert.deepEqual(d.services.map(s=>s.serviceId),[2,4]); assert.equal(d.actualAmount,300000);
    assert.equal(d.calendarColor,'mint'); assert.equal(d.bufferMinutes,20);
  });
  created.push(booked.id);
  await check(p+'/bookings/'+booked.id,200,{},d=>assert.equal(d.reference,booked.reference));
  await check(p+'/bookings/'+booked.reference,200,{},d=>assert.equal(d.id,booked.id));
  await check(p+'/bookings/'+booked.id,404,{bearer:t2});
  await check(p+'/bookings/'+booked.id,404,patch({status:'CANCELLED'},t2));
  await check(p+'/bookings/'+booked.reference+'/reschedule',404,post({startTime:stamp(date,'15:00')},t2));
  await check(qs,200,{},d=>assert(!d.some(s=>Date.parse(s.startTime)<Date.parse(start)+90*60000&&Date.parse(s.endTime)>Date.parse(start))));
  const before=await check(p+'/clients',200);
  await check(p+'/bookings/master',409,post({...payload,clientId:undefined,clientName:'Smoke rollback '+Date.now()}));
  const after=await check(p+'/clients',200);
  assert.equal(after.length,before.length);
  const racePayload={...payload,startTime:stamp(date,'14:00'),clientId:3};
  const attempts=await Promise.all([request(p+'/bookings/master',post(racePayload)),request(p+'/bookings/master',post(racePayload))]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[201,409]); created.push(attempts.find(r=>r.status===201).data.id); console.log('PASS simultaneous booking race'); passed++;
  await check(p+'/bookings/'+booked.reference+'/reschedule',200,post({startTime:stamp(date,'16:00')}),d=>assert.equal(d.startTime,stamp(date,'16:00')));
  await check(p+'/bookings/'+booked.reference+'/amount',200,patch({actualAmount:321050}),d=>assert.equal(d.actualAmount,321100));
  await check(p+'/bookings/'+booked.reference+'/amount',200,patch({actualAmount:null}),d=>assert.equal(d.amountStatus,'UNSET'));
  await check(p+'/bookings/'+booked.reference+'/amount',200,patch({resetToDefault:true}),d=>assert.equal(d.actualAmount,300000));
  const listing=await check(p+'/bookings?from='+date+'&to='+date+'&order=asc&limit=1',200,{},d=>assert(d.nextCursor));
  await check(p+'/bookings?from='+date+'&to='+date+'&order=asc&limit=1&cursor='+listing.nextCursor,200,{},d=>assert.notEqual(d.data[0].id,listing.data[0].id));
  await check(p+'/bookings?cursor='+booked.id,400,{bearer:t2});
  await check(p+'/bookings/'+booked.id,200,patch({status:'CANCELLED'}),d=>assert.equal(d.status,'CANCELLED'));
  await check(p+'/bookings/'+booked.id,400,patch({status:'CONFIRMED'}));
  // The mock deliberately mirrors manual backdated records: pick a historic day and existing client.
  const historic=day(-20-Math.floor(Math.random()*250));
  await check(p+'/bookings/master',201,post({serviceId:1,clientId:1,startTime:stamp(historic,'14:20')}),d=>assert.equal(d.status,'COMPLETED'));
  console.log('Passed',passed,'HTTP checks');
} finally {
  for(const id of created) await request(p+'/bookings/'+id,patch({status:'CANCELLED'})).catch(()=>{});
}
