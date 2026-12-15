# Hasan Pay Gateway — Prototype (TEST MODE)

> ⚠️ **এটা প্রোটোটাইপ। আসল টাকা লেনদেন হয় না।** bKash/Nagad-এর অফিসিয়াল API ছাড়া আসল পেমেন্ট নেওয়া যাবে না — সেজন্য মার্চেন্ট অ্যাকাউন্ট + বাংলাদেশ ব্যাংকের লাইসেন্সপ্রাপ্ত পেমেন্ট গেটওয়ে (SSLCommerz / PortPos / bKash PGW) লাগবে।

Merchant signup → API key → payment create → checkout (bKash/Nagad) → TrxID verify → signed webhook → dashboard. Zero dependencies (শুধু Node.js 18+)।

## Run
```bash
node src/server.js        # http://localhost:3000
npm test                  # 5 tests
```

## Flow
1. `/` পেজে merchant signup — `apiKey` একবারই দেখাবে, সেভ করুন।
2. মার্চেন্ট সার্ভার থেকে payment তৈরি:
```bash
curl -X POST localhost:3000/api/payments -H 'x-api-key: sk_test_...' \
  -H 'Content-Type: application/json' -d '{"amount":500,"orderId":"ORD-1"}'
# → { payment, checkoutUrl: "/checkout/pay_..." }
```
3. কাস্টমার checkout পেজে bKash/Nagad বেছে TrxID দেয়। **Test TrxID:** `DEMO1234` অথবা `TEST` দিয়ে শুরু (যেমন `TEST12345`)। একই TrxID দ্বিতীয়বার চলবে না।
4. পেমেন্ট paid/failed হলে merchant-এর webhook URL-এ POST যাবে, header `X-HasanPay-Signature: sha256=<HMAC>` (webhookSecret দিয়ে যাচাই করুন)।
5. Login করে dashboard-এ stats, payment list, webhook delivery status।

## API
| Method | Path | Auth |
|---|---|---|
| POST | `/api/signup` `{name,email,password,webhookUrl?}` | — |
| POST | `/api/login` / `/api/logout` | cookie |
| POST | `/api/payments` `{amount,orderId}` | `x-api-key` |
| GET | `/api/payments/:id` | api key / cookie |
| POST | `/api/checkout/:id` `{method:"bkash"\|"nagad",trxid}` | — |
| GET | `/api/dashboard`, POST `/api/settings` | cookie |

## Security notes
Password scrypt-hash, API key শুধু hash সংরক্ষিত, HttpOnly cookie, rate limit, security headers, TrxID reuse blocked।
Production-এর আগে লাগবে: আসল PGW integration, PostgreSQL, HTTPS, webhook retry queue, refund, audit log, KYC/লাইসেন্স।

Data: `data.json` (git-এ ওঠে না)। `PORT`, `DATA_FILE` env দিয়ে বদলানো যায়।
