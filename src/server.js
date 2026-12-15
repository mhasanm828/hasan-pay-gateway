// Hasan Pay Gateway — TEST MODE ONLY. No real bKash/Nagad money moves here.
// TrxID "verification" is simulated: any unused 8-16 char alphanumeric TrxID
// starting with TEST, or the demo code DEMO1234, is accepted once.
const http = require('http'), fs = require('fs'), path = require('path');
const { db, save } = require('./store');
const { hashPw, verifyPw, sha256, id, sign } = require('./security');
const PORT = process.env.PORT || 3000;
const sessions = new Map(); const hits = new Map();

function rateLimit(req,res){ const k=req.socket.remoteAddress, now=Date.now();
  const a=(hits.get(k)||[]).filter(x=>now-x<60000); a.push(now); hits.set(k,a);
  if(a.length>120){ send(res,429,{error:'too many requests'}); return true; } return false; }
function send(res,code,obj,headers={}){ const b=typeof obj==='string'?obj:JSON.stringify(obj);
  res.writeHead(code,{'Content-Type':typeof obj==='string'?'text/html; charset=utf-8':'application/json',
  'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',...headers}); res.end(b); }
const body = req => new Promise(r=>{ let d=''; req.on('data',c=>{d+=c; if(d.length>1e6)req.destroy();}); req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch{r({})}}); });
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function merchantFromSession(req){ const sid=(req.headers.cookie||'').match(/sid=([a-f0-9]+)/)?.[1]; return db.merchants.find(m=>m.id===sessions.get(sid)); }
function merchantFromApiKey(req){ const k=req.headers['x-api-key']; return k && db.merchants.find(m=>m.apiKeyHash===sha256(k)); }

async function fireWebhook(pay){
  const m = db.merchants.find(x=>x.id===pay.merchantId);
  const payload = JSON.stringify({event:'payment.'+pay.status, payment:{id:pay.id,amount:pay.amount,method:pay.method,trxid:pay.trxid,status:pay.status,orderId:pay.orderId}});
  const rec = { id:id('wh'), paymentId:pay.id, url:m.webhookUrl||null, payload, status:'skipped', at:new Date().toISOString() };
  if(m.webhookUrl){ try{ const r=await fetch(m.webhookUrl,{method:'POST',headers:{'Content-Type':'application/json','X-HasanPay-Signature':sign(m.webhookSecret,payload)},body:payload,signal:AbortSignal.timeout(5000)});
    rec.status=r.ok?'delivered':'failed:'+r.status; }catch(e){ rec.status='failed:'+e.message; } }
  db.webhooks.push(rec); save(); return rec;
}

const handler = async (req,res)=>{
  if(rateLimit(req,res)) return;
  const u = new URL(req.url,'http://x'), p=u.pathname;
  // ---- pages ----
  if(req.method==='GET' && (p==='/'||p==='/dashboard')) return send(res,200,fs.readFileSync(path.join(__dirname,'..','public','index.html'),'utf8'));
  if(req.method==='GET' && p.startsWith('/checkout/')){
    const pay=db.payments.find(x=>x.id===p.split('/')[2]);
    if(!pay) return send(res,404,{error:'payment not found'});
    return send(res,200,checkoutPage(pay));
  }
  // ---- auth ----
  if(req.method==='POST' && p==='/api/signup'){ const b=await body(req);
    if(!b.name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email||'')||(b.password||'').length<8) return send(res,400,{error:'name, valid email, password 8+ chars required'});
    if(db.merchants.some(m=>m.email===b.email)) return send(res,409,{error:'email already registered'});
    const apiKey='sk_test_'+require('crypto').randomBytes(24).toString('hex');
    const m={id:id('mer'),name:b.name,email:b.email,passwordHash:hashPw(b.password),apiKeyHash:sha256(apiKey),
      webhookUrl:b.webhookUrl||'',webhookSecret:'whsec_'+require('crypto').randomBytes(16).toString('hex'),createdAt:new Date().toISOString()};
    db.merchants.push(m); save();
    return send(res,201,{merchant:{id:m.id,name:m.name,email:m.email},apiKey,webhookSecret:m.webhookSecret,note:'Save apiKey now — shown once. TEST MODE.'});
  }
  if(req.method==='POST' && p==='/api/login'){ const b=await body(req);
    const m=db.merchants.find(x=>x.email===b.email);
    if(!m||!verifyPw(b.password||'',m.passwordHash)) return send(res,401,{error:'invalid credentials'});
    const sid=require('crypto').randomBytes(24).toString('hex'); sessions.set(sid,m.id);
    return send(res,200,{ok:true},{'Set-Cookie':`sid=${sid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`});
  }
  if(req.method==='POST' && p==='/api/logout'){ return send(res,200,{ok:true},{'Set-Cookie':'sid=; HttpOnly; Path=/; Max-Age=0'}); }
  // ---- payments API (merchant server -> gateway, x-api-key) ----
  if(req.method==='POST' && p==='/api/payments'){ const m=merchantFromApiKey(req); if(!m) return send(res,401,{error:'invalid api key'});
    const b=await body(req); const amount=Number(b.amount);
    if(!(amount>0)||amount>1000000) return send(res,400,{error:'amount must be 1..1000000 BDT'});
    const pay={id:id('pay'),merchantId:m.id,amount,orderId:String(b.orderId||''),status:'pending',method:null,trxid:null,createdAt:new Date().toISOString()};
    db.payments.push(pay); save();
    return send(res,201,{payment:pay,checkoutUrl:`/checkout/${pay.id}`});
  }
  if(req.method==='GET' && p.startsWith('/api/payments/')){ const m=merchantFromApiKey(req)||merchantFromSession(req); if(!m) return send(res,401,{error:'auth required'});
    const pay=db.payments.find(x=>x.id===p.split('/')[3]&&x.merchantId===m.id);
    return pay?send(res,200,{payment:pay}):send(res,404,{error:'not found'});
  }
  // ---- checkout submit: choose bKash/Nagad + TrxID verify (simulated) ----
  if(req.method==='POST' && p.startsWith('/api/checkout/')){ const pay=db.payments.find(x=>x.id===p.split('/')[3]);
    if(!pay) return send(res,404,{error:'not found'}); if(pay.status!=='pending') return send(res,409,{error:'already '+pay.status});
    const b=await body(req);
    if(!['bkash','nagad'].includes(b.method)) return send(res,400,{error:'method must be bkash or nagad'});
    const trxid=String(b.trxid||'').toUpperCase().trim();
    if(!/^[A-Z0-9]{8,16}$/.test(trxid)) return send(res,400,{error:'TrxID format invalid (8-16 letters/numbers)'});
    if(db.payments.some(x=>x.trxid===trxid&&x.status==='paid')) return send(res,409,{error:'TrxID already used'});
    // TEST MODE rule: DEMO1234 or TEST* passes; anything else fails like a real mismatch.
    const ok = trxid==='DEMO1234' || trxid.startsWith('TEST');
    pay.method=b.method; pay.trxid=trxid; pay.status=ok?'paid':'failed'; pay.paidAt=ok?new Date().toISOString():null; save();
    const wh=await fireWebhook(pay);
    return send(res,ok?200:402,{status:pay.status,webhook:wh.status,message:ok?'Payment verified (test mode)':'TrxID not matched (test mode: use DEMO1234 or TESTxxxx)'});
  }
  // ---- dashboard data ----
  if(req.method==='GET' && p==='/api/dashboard'){ const m=merchantFromSession(req); if(!m) return send(res,401,{error:'login required'});
    const pays=db.payments.filter(x=>x.merchantId===m.id);
    return send(res,200,{merchant:{name:m.name,email:m.email,webhookUrl:m.webhookUrl},
      stats:{total:pays.length,paid:pays.filter(x=>x.status==='paid').length,
        volume:pays.filter(x=>x.status==='paid').reduce((s,x)=>s+x.amount,0)},
      payments:pays.slice(-50).reverse(), webhooks:db.webhooks.filter(w=>pays.some(x=>x.id===w.paymentId)).slice(-20).reverse()});
  }
  if(req.method==='POST' && p==='/api/settings'){ const m=merchantFromSession(req); if(!m) return send(res,401,{error:'login required'});
    const b=await body(req); if(b.webhookUrl && !/^https?:\/\//.test(b.webhookUrl)) return send(res,400,{error:'webhookUrl must be http(s)'});
    m.webhookUrl=b.webhookUrl||''; save(); return send(res,200,{ok:true}); }
  send(res,404,{error:'not found'});
};
const server = http.createServer(handler);
function checkoutPage(pay){ return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Checkout — Hasan Pay (Test)</title><style>body{font-family:system-ui;max-width:420px;margin:40px auto;padding:16px}button{width:100%;padding:14px;border:0;border-radius:10px;background:#e2136e;color:#fff;font-size:16px}.n{background:#f6921e}input{width:100%;padding:12px;margin:8px 0;box-sizing:border-box}.card{border:1px solid #ddd;border-radius:14px;padding:20px}</style></head>
<body><div class="card"><h2>💳 Hasan Pay <small>(TEST MODE)</small></h2>
<p>Amount: <b>৳${esc(pay.amount)}</b> &nbsp; Order: ${esc(pay.orderId||'-')}</p>
<label><input type="radio" name="m" value="bkash" checked> bKash</label>
<label><input type="radio" name="m" value="nagad"> Nagad</label>
<p>Send Money করুন, তারপর TrxID দিন।<br><small>Test TrxID: <code>DEMO1234</code> অথবা <code>TEST</code> দিয়ে শুরু যেকোনো কোড</small></p>
<input id="t" placeholder="TrxID e.g. DEMO1234"><button onclick="pay()">Verify & Pay</button><p id="msg"></p></div>
<script>async function pay(){const r=await fetch('/api/checkout/${pay.id}',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:document.querySelector('input[name=m]:checked').value,trxid:document.getElementById('t').value})});const d=await r.json();document.getElementById('msg').textContent=(r.ok?'✅ ':'❌ ')+d.message;}</script></body></html>`; }
if(require.main===module) server.listen(PORT,()=>console.log(`Hasan Pay (TEST) http://localhost:${PORT}`));
module.exports = server; module.exports.handler = handler;
