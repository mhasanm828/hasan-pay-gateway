const crypto = require('crypto');
const hashPw = pw => { const s=crypto.randomBytes(16).toString('hex'); return s+':'+crypto.scryptSync(pw,s,64).toString('hex'); };
const verifyPw = (pw, stored) => { const [s,h]=stored.split(':'); const x=crypto.scryptSync(pw,s,64); return crypto.timingSafeEqual(x, Buffer.from(h,'hex')); };
const sha256 = v => crypto.createHash('sha256').update(v).digest('hex');
const id = p => p+'_'+crypto.randomBytes(12).toString('hex');
const sign = (secret, body) => 'sha256='+crypto.createHmac('sha256',secret).update(body).digest('hex');
module.exports = { hashPw, verifyPw, sha256, id, sign };
