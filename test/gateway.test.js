const {test,before,after}=require('node:test'); const assert=require('node:assert');
process.env.DATA_FILE=require('os').tmpdir()+'/hasanpay-test-'+Date.now()+'.json';
const server=require('../src/server'); let base,apiKey,payId;
before(async()=>{await new Promise(r=>server.listen(0,r)); base='http://127.0.0.1:'+server.address().port;});
after(()=>server.close());
const J=async(u,b,h={})=>{const r=await fetch(base+u,{method:'POST',headers:{'Content-Type':'application/json',...h},body:JSON.stringify(b)});return{s:r.status,d:await r.json(),h:r.headers};};
test('signup gives api key once',async()=>{const r=await J('/api/signup',{name:'Demo Shop',email:'a@b.com',password:'password123'});assert.equal(r.s,201);apiKey=r.d.apiKey;assert.match(apiKey,/^sk_test_/);});
test('create payment + checkout DEMO1234 pays',async()=>{
  const r=await J('/api/payments',{amount:500,orderId:'ORD-1'},{'x-api-key':apiKey});assert.equal(r.s,201);payId=r.d.payment.id;
  const c=await J('/api/checkout/'+payId,{method:'bkash',trxid:'DEMO1234'});assert.equal(c.d.status,'paid');});
test('same TrxID cannot reuse',async()=>{
  const r=await J('/api/payments',{amount:100},{'x-api-key':apiKey});
  const c=await J('/api/checkout/'+r.d.payment.id,{method:'nagad',trxid:'DEMO1234'});assert.equal(c.s,409);});
test('bad api key rejected',async()=>{const r=await J('/api/payments',{amount:10},{'x-api-key':'sk_test_wrong'});assert.equal(r.s,401);});
test('login + dashboard',async()=>{
  const r=await J('/api/login',{email:'a@b.com',password:'password123'});assert.equal(r.s,200);
  const cookie=r.h.get('set-cookie').split(';')[0];
  const d=await fetch(base+'/api/dashboard',{headers:{cookie}}).then(x=>x.json());
  assert.equal(d.stats.paid,1);assert.equal(d.stats.volume,500);});
