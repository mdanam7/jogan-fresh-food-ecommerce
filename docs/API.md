# JOGAN API (Phases 1–6)
Base `/api`. JSON. Auth via httpOnly cookie `jogan_token`. State-changing requests need the `X-Requested-With: JOGAN` header (the bundled client sends it). Errors: `{ error, message, fields? }`.

## Auth & account
| Method | Path | Notes |
|---|---|---|
| POST | /auth/register | customer only |
| POST | /auth/login · /auth/logout · GET /auth/me | logout invalidates all sessions |
| PATCH | /me/profile · POST /me/password | password change signs out other devices |
| GET/POST/PUT/DELETE | /me/addresses[/:id] | |
| GET/POST | /me/notifications, /me/notifications/read | |

## Catalog (public read)
| GET | /categories?all=1 | tree with subcategories |
| POST/PUT/DELETE | /categories[/:id], /subcategories[/:id] | admin; 409 if in use |
| GET | /products | `q, category, subcategory, minPrice, maxPrice, minRating, availability, origin, type, sort(popular\|price_asc\|price_desc\|rating\|newest), page, limit` |
| GET | /products/suggest?q= · /products/filters · /products/:id · /products/:id/reviews | |
| GET | /products/manage/list · /products/manage/low-stock | seller (own) / admin |
| POST/PUT/DELETE | /products[/:id] | seller own / admin; delete archives if ordered |
| PATCH | /products/:id/inventory | `quantity` or `delta`, `lowStockThreshold`, `status` |
| POST/DELETE | /products/:id/images[/:imageId] | multipart field `image` |
| GET/POST | /products/:id/review-eligibility, /products/:id/reviews | verified purchasers, once per order item |
| GET/POST/PUT | /delivery/zones[/:id] | admin write |
| POST | /coupons/validate | preview only; checkout recomputes |
| GET/POST/DELETE | /wishlist[/:productId] | |

## Cart & orders (customer)
| GET | /cart?zoneId= | server-priced totals + stock issues |
| POST | /cart/items | `{productId, variantId?, quantity}` |
| PATCH/DELETE | /cart/items/:id · PATCH /cart/items/:id/variant · DELETE /cart | |
| POST | /orders/checkout | `{idempotencyKey(uuid), recipientName, phone, email, addressLine, area, zoneId, paymentMethod(cod\|bkash\|nagad\|card), couponCode?, notes?, saveAddress?}` → `{order, payment?}` |
| GET | /orders · /orders/:id · /orders/:id/invoice | |
| POST | /orders/:id/cancel | placed / confirmed / pending_payment only |
| GET | /manage/orders · PATCH /manage/orders/:id/status | seller (own items) / admin; forward-only transitions |

Order statuses: `pending_payment → placed → confirmed → processing → preparing → out_for_delivery → delivered`, or `cancelled`.

## Payments (sandbox)
| POST | /payments/orders/:id/session | (re)start payment for unpaid order |
| POST | /payments/orders/:id/verify | server-to-server verification |
| GET | /payments/sandbox/:ref · POST /payments/sandbox/:ref/confirm · /cancel | test gateway; wallet+PIN required |
| POST | /payments/webhook/callback | HMAC-signed provider callback |

## Messaging
REST: `GET /conversations`, `GET /conversations/unread`, `POST /conversations {kind: product\|order\|support, productId?, orderId?, message?}`, `GET|POST /conversations/:id/messages`, `POST /conversations/:id/read`, `GET /admin/conversations` (admin moderation).
Socket.IO (cookie-authenticated): client→server `message:send {conversationId, body}` (ack), `message:read`, `typing`; server→client `message:new`, `message:read`, `typing`, `presence`, `notification:new`.

## Admin
`GET /admin/users`, `POST /admin/sellers`, `PATCH /admin/users/:id/active`.
