const fs = require('fs'); const path = require('path');
const FILE = process.env.DATA_FILE || (process.env.VERCEL ? '/tmp/hasan-pay-data.json' : path.join(__dirname, '..', 'data.json'));
let db = { merchants: [], payments: [], webhooks: [] };
try { db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
let t; function save(){ clearTimeout(t); t=setTimeout(()=>{try{fs.writeFileSync(FILE, JSON.stringify(db,null,2))}catch{}},50); }
module.exports = { db, save };
