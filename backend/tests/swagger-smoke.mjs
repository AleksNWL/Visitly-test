import assert from 'node:assert/strict';
const base=(process.env.VISITLY_TEST_URL??'http://127.0.0.1:3301').replace(/\/$/,'');
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base))throw Error('Use local test API');
const res=await fetch(base+'/api/docs-json');
assert.equal(res.status,200);
const doc=await res.json();
assert.equal(doc.info.title,'Visitly-test API');
assert.equal(doc.components.securitySchemes['master-jwt'].scheme,'bearer');
const expected=[
 ['get','/api/health/live'],['get','/api/health/ready'],
 ['get','/api/v1/masters/me'],
 ['get','/api/v1/clients'],['get','/api/v1/clients/{clientId}'],
 ['get','/api/v1/services'],['get','/api/v1/services/{id}'],
 ['get','/api/v1/slots/master/bookable'],['get','/api/v1/slots/master/bookable-availability'],
 ['get','/api/v1/bookings'],['get','/api/v1/bookings/active-count'],['get','/api/v1/bookings/{id}'],
 ['post','/api/v1/bookings/master'],['post','/api/v1/bookings/{id}/reschedule'],
 ['patch','/api/v1/bookings/{id}'],['patch','/api/v1/bookings/{id}/amount'],
];
const all=Object.values(doc.paths).reduce((sum,path)=>sum+Object.keys(path).filter(x=>['get','post','patch','put','delete'].includes(x)).length,0);
assert.equal(all,expected.length);
for(const [method,path] of expected){
 const op=doc.paths[path]?.[method];
 assert(op?.summary,path+' '+method+' lacks documentation');
 assert(op.responses[method==='post'&&path.endsWith('/master')?'201':'200']?.content?.['application/json']?.schema,path+' missing success schema');
 if(path.startsWith('/api/v1/')){assert(op.security?.some(x=>'master-jwt' in x),path+' missing authorization');assert(op.responses['401'],path+' missing 401');}
 else assert(!op.security?.length,path+' public health should have no auth');
 if(method==='patch'||method==='post'){assert(op.requestBody?.content?.['application/json']?.schema,path+' missing body schema');assert(op.responses['400']);assert(op.responses['404']);}
 if(path.endsWith('/master')&&method==='post')assert(op.responses['409']);
 console.log('PASS OpenAPI',method.toUpperCase(),path);
}
for(const [path,names] of [
 ['/api/v1/slots/master/bookable',['date','serviceIds','serviceId']],
 ['/api/v1/slots/master/bookable-availability',['from','to','serviceIds','serviceId']],
 ['/api/v1/bookings',['from','to','limit','order','cursor']],
 ['/api/v1/bookings/{id}',['id']],
]){
 const actual=doc.paths[path].get.parameters.map(x=>x.name);
 for(const name of names)assert(actual.includes(name),'Missing '+name+' for '+path);
}
assert(doc.components.schemas.CreateMasterBookingDto.properties.clientId);
assert(doc.components.schemas.CreateMasterBookingDto.properties.serviceIds);
assert(doc.components.schemas.CreateMasterBookingDto.required.includes('startTime'));
const ui=await fetch(base+'/api/docs');
assert.equal(ui.status,200);
assert((await ui.text()).includes('swagger-ui'));
const bundle=await fetch(base+'/api/docs/swagger-ui-bundle.js');
assert.equal(bundle.status,200);
assert((await bundle.arrayBuffer()).byteLength>1000);
console.log('PASS Swagger UI and JS bundle; '+expected.length+' routes documented');
