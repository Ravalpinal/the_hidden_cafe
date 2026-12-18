# The Hidden Café & Restro — Production Deployment Guide

## 1. Architecture Overview
- **Next.js App (`src/`)**: Single App Router application handling customer QR ordering, Owner/Admin dashboard, Kitchen Display System, and REST/SSE APIs.
- **Database**: Supabase PostgreSQL (`DATABASE_URL` via PgBouncer transaction pooler `:6543`, `DIRECT_URL` via session pooler `:5432` for Prisma migrations).
- **Local Thermal Printer (`printer-agent/`)**: Runs on the **cafe counter PC / Raspberry Pi**, pulling print jobs securely over outbound HTTPS with `PRINTER_AGENT_SECRET`.

---

## 2. Hosting Recommendations
- **Recommended (Full SSE Real-Time Support):** Deploy the Next.js app to **Render**, **Railway**, or an **Ubuntu VPS (PM2 + Nginx + HTTPS)**. Long-running Node processes keep `/api/realtime/stream` Server-Sent Events instant.
- **Alternative (Serverless / Vercel):** Configure optional **Pusher** environment variables (`NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER`, `PUSHER_APP_ID`, `PUSHER_SECRET`) so `src/lib/realtime.js` fans out events across serverless invocations, alongside the durable `OutboxEvent` relay.

---

## 3. Required Production Environment Variables
Set these in your hosting provider (never commit `.env` to Git):

```env
DATABASE_URL="postgresql://postgres.<ref>:<url-encoded-pass>@<host>:6543/postgres?pgbouncer=true&sslmode=require"
DIRECT_URL="postgresql://postgres.<ref>:<url-encoded-pass>@<host>:5432/postgres?sslmode=require"
NEXT_PUBLIC_APP_URL="https://your-cafe-domain.com"
AUTH_SECRET="<generate-64-char-random-hex>"
PRINTER_AGENT_SECRET="<generate-64-char-random-hex>"
```

Generate strong secrets with Node.js:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 4. Database Setup & Build Commands
```bash
npm install
npm run db:deploy
npm run db:seed
npm run build
npm start
```

---

## 5. Local Counter Printer Agent Setup
On the cafe counter PC:
1. Copy `printer-agent/.env.example` to `printer-agent/.env`.
2. Set `APP_URL="https://your-cafe-domain.com"` and matching `PRINTER_AGENT_SECRET`.
3. Set `PRINTER_MODE="SIMULATOR"` (no hardware), `"NETWORK"` (`PRINTER_HOST` + `PRINTER_PORT=9100`), or `"USB_SHARE"` (`PRINTER_USB_TARGET`).
4. Run `npm run printer:start`.

---

## 6. Post-Deployment Security Checklist
- [ ] HTTPS enforced (so `httpOnly` `hc_session` and `hc_qr_session` cookies are sent with `Secure`).
- [ ] All seeded staff passwords (`CafeAdmin@123`) changed immediately in `/admin/users`.
- [ ] Table QR codes printed from `/admin/tables` point to `/scan/<qrToken>` (which sets a 5-minute unshareable `hc_qr_session` cookie and redirects to `/menu`).
- [ ] Old/compromised table QR tokens regenerated from `/admin/tables` when needed.
