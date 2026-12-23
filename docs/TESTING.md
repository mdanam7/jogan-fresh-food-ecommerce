# Test checklist
Legend: ✅ automated & passing · 🖐 manual · ⏳ later phase

| # | Item | Status |
|---|---|---|
| 1 | Customer registration & login | ✅ |
| 2–3 | Admin / seller login | ✅ |
| 4–6 | Product create / edit / delete | ✅ (API) · 🖐 UI form |
| 7 | Search (Bengali, English, partial, suggestions) | ✅ |
| 8–10 | Category, price, rating filters | ✅ category/price · 🖐 rating UI |
| 11 | Cart | ✅ |
| 12 | Checkout (COD, idempotency, coupon) | ✅ |
| 13 | Payment sandbox (wrong PIN, success, duplicate, forged webhook, expiry) | ✅ |
| 14 | Order tracking & status flow | ✅ API · 🖐 timeline UI |
| 15 | Inventory updates / oversell guard | ✅ |
| 16–17 | Real-time messaging & history | ✅ |
| 18–20 | Special booking, quotation, tracking | ⏳ Phase 7 |
| 21 | Delivery status updates | ✅ (via order status) |
| 22 | RBAC | ✅ |
| 23 | Mobile responsiveness | 🖐 test at 375 px (bottom nav, single-pane chat) |
| 24 | Performance (Lighthouse) | ⏳ Phase 10 — not yet measured |
| 25 | Error handling | ✅ validation/409/401/403/404 · 🖐 offline states |

Manual smoke: register → add Rui (processing option) → checkout with bKash sandbox → wrong PIN → correct PIN → track order → login as seller → advance status → chat from the product page in two browsers.
