# জোগান (JOGAN) — Premium Fresh Food E-Commerce

> সতেজতার নিশ্চয়তা, মানের সাথে আপোষ নয়।

**Build status: Phases 1–6 of 10 complete and tested (60%).** Phases 7–10 (Special Booking UI/workflow, delivery admin UI, admin dashboard & analytics, final optimisation/docs) are **not built yet** — see [Known Limitations](#15-known-limitations).

## 1. Project Overview
Full-stack e-commerce platform for premium fish, chicken and duck in Bangladesh: catalog, cart, checkout with sandbox payments, order tracking, seller/admin management, and real-time chat.

## 2. Project Objectives
Deliver a secure, scalable, accessible (large Bengali typography, 44px+ targets, keyboard focus) store whose price, stock and payment logic all live on the server.

## 3. Technology Stack
React 19 · TypeScript · Tailwind CSS 3 · React Router · Axios · Lucide · Recharts (installed, used in Phase 9) · Node.js · Express 4 · TypeScript · MySQL 8 / MariaDB 10.6+ (`mysql2`) · Socket.IO · JWT in httpOnly cookie · bcrypt (`bcryptjs`, cost 12) · Zod · Helmet · express-rate-limit · Vitest + Supertest.

## 4. Installation
```bash
git clone <your-repo> jogan && cd jogan
cd backend && npm install && cd ../frontend && npm install
```
Requirements: Node 20+, MySQL 8 (or MariaDB 10.6+).

## 5. Database Setup
```sql
CREATE USER 'jogan'@'localhost' IDENTIFIED BY 'choose_a_strong_password';
GRANT ALL ON jogan.* TO 'jogan'@'localhost';
GRANT ALL ON `jogan\_test`.* TO 'jogan'@'localhost';   -- only needed for automated tests
```
Then `cd backend && npm run migrate && npm run seed` (creates the `jogan` database from `database/schema.sql`, then loads 4 delivery zones, 2 coupons, 3 categories, 50 products, demo users).

## 6. Environment Configuration
`cp backend/.env.example backend/.env`, fill DB credentials, and generate two secrets:
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` → `JWT_SECRET`, `GATEWAY_SECRET`. `.env` is git-ignored; never commit it.

## 7. Frontend Execution
`cd frontend && npm run dev` → http://localhost:5173 (proxies `/api`, `/uploads`, `/socket.io` to :4000). Production: `npm run build` (route-level code splitting, lazy images).

## 8. Backend Execution
`cd backend && npm run dev` → http://localhost:4000 · Production: `npm run build && npm start` behind HTTPS with `COOKIE_SECURE=true`, `NODE_ENV=production`.

## 9. Demo Accounts (local development only — seeded by `npm run seed`)
| Role | Email | Password |
|---|---|---|
| Admin | admin@jogan.test | Admin@12345 |
| Seller (fish) | seller1@jogan.test | Seller@12345 |
| Seller (poultry) | seller2@jogan.test | Seller@12345 |
| Customer | customer1@jogan.test / customer2@jogan.test | Customer@12345 |

Sandbox payment test wallet: `01700000000`, PIN `1234` (configurable). Coupons: `WELCOME10` (10%, max ৳300, min ৳1000), `FRESH100` (৳100 off, min ৳1500). **Change/delete demo accounts before any real deployment.**

## 10. API Overview
See [docs/API.md](docs/API.md). REST under `/api`, Socket.IO on the same origin.

## 11. Database Structure
`database/schema.sql` — 31 InnoDB tables (all 29 suggested + `sandbox_transactions`, `settings`), utf8mb4, foreign keys, unique constraints, CHECK constraints (non-negative stock, rating 1–5), indexes on search/sort/lookup columns. Core: `users` → `orders` → `order_items`/`payments`/`deliveries`/`order_status_history`; `categories` → `subcategories` → `products` → `inventory`/`product_images`/`product_variants`; `conversations` → `conversation_participants` + `messages`; booking tables are created and ready for Phase 7.

## 12. Headline Feature — জোগান আয়োজন বুকিং (Event Reservation)
**Schema is in place** (`bookings`, `booking_items`, `quotations`, `booking_status_history`, `settings` for minimum advance days / bulk quantity) and chat already supports a `booking` conversation type. The booking API, customer pages, quotation workflow and admin review UI are **Phase 7 — not implemented yet**.

## 13. Security Implementation
- Passwords: bcrypt (cost 12); login uses a dummy hash for unknown emails (timing), generic error text, 5-failure/15-minute lockout, rate limits.
- Sessions: JWT in `httpOnly` + `SameSite=Lax` (+ `Secure` in prod) cookie; every request re-checks the user's `is_active` and `token_version`, so **logout and password change invalidate sessions server-side**.
- RBAC middleware on every private route; sellers can only touch their own products and orders containing them, and **never see customer phone/email/address**; customers only see their own orders (others get 404).
- CSRF: strict CORS + `Origin`/`X-Requested-With` check on all state-changing requests.
- Zod validation on all inputs; all SQL uses bound parameters; React escapes all output (XSS); Helmet headers; upload whitelist (JPG/PNG/WebP, 3 MB, random names).
- Money: prices, delivery fee, coupon discount and totals recomputed on the server inside a transaction; stock rows locked (`FOR UPDATE`) and decremented with `quantity >= ?` guard (no overselling); checkout is idempotent (`idempotencyKey`).
- Payments: provider callback is HMAC-SHA256 signed and verified (timing-safe), amount re-checked, processed exactly once, unique transaction IDs, server-to-server verification endpoint; no card/wallet credentials are stored. Unpaid online orders expire after 30 minutes and release stock.

## 14. Testing Instructions
```bash
cd backend
DB_USER=jogan DB_PASSWORD=... npm test       # recreates & seeds database `jogan_test` (needs the extra GRANT above and `mysql -uroot` access)
npm run typecheck && cd ../frontend && npm run build
```
Automated (18 tests, all passing at the time of writing): auth & lockout basics, RBAC, Bengali/English/partial search, filters/sort, seller CRUD ownership, dynamic categories, cart validation, COD + sandbox checkout, idempotency, **concurrent-checkout oversell protection**, forged-webhook rejection, no double payment processing, cancellation restock, payment expiry, verified-purchase reviews, Socket.IO delivery/read receipts/participant enforcement. Manual checklist: [docs/TESTING.md](docs/TESTING.md).

## 15. Known Limitations
- **Not built yet:** Phases 7–10 — Special Booking workflow/pages, About/Contact/FAQ/Privacy/Terms pages, admin dashboard with charts (Recharts), customer/seller/coupon/review/payment admin modules, delivery-zone admin UI (API exists), Lighthouse performance work, backup scripts.
- **Performance:** the "<2 s" target has **not been measured**; Lighthouse has not been run. No such claim is made.
- **Payments are sandbox only.** bKash/Nagad/card adapters need merchant credentials; swap the provider inside `backend/src/services/payments.ts`.
- **Product photography:** seed products have no photos (elegant placeholders render); upload real images via Manage → Products. 
- `bcryptjs` (pure-JS bcrypt) is used instead of native `bcrypt` to avoid native build issues; the hash format is identical and can be swapped 1:1.
- Seed data deduplicates seafood listed twice in the brief (সামুদ্রিক চিংড়ি, কাঁকড়া, লবস্টার appear once under সামুদ্রিক মাছ). Each poultry breed is its own subcategory with one starter product.
- Email/SMS notifications are in-app only (notification table + Socket.IO).

## Backup & Recovery
Nightly: `mysqldump --single-transaction --routines -u jogan -p jogan | gzip > jogan_$(date +%F).sql.gz` and archive `backend/uploads/`. Restore: `gunzip -c jogan_DATE.sql.gz | mysql -u jogan -p jogan`. Keep backups off the server and test a restore regularly.
