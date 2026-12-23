import { execSync } from 'child_process';
import http from 'http';
import { AddressInfo } from 'net';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';

let app: any; let server: http.Server; let port: number; let pool: any;
const H = { 'X-Requested-With': 'JOGAN' };
const uuid = () => crypto.randomUUID();
const addr = { recipientName: 'টেস্ট গ্রাহক', phone: '01712345678', email: 'c@test.dev', addressLine: 'বাড়ি ১২, রোড ৫, ধানমন্ডি', area: 'ধানমন্ডি', zoneId: 1 };

async function login(email: string, password: string) {
  const a = request.agent(app); const r = await a.post('/api/auth/login').set(H).send({ email, password });
  expect(r.status).toBe(200); return a;
}

beforeAll(async () => {
  const env = { ...process.env, NODE_ENV: 'development', DB_NAME: 'jogan_test', JWT_SECRET: 'x'.repeat(48), GATEWAY_SECRET: 'y'.repeat(48) };
  execSync('mysql -uroot -e "DROP DATABASE IF EXISTS jogan_test; CREATE DATABASE jogan_test CHARACTER SET utf8mb4"', { stdio: 'pipe' });
  execSync('npx tsx src/scripts/migrate.ts', { env, stdio: 'pipe' });
  execSync('npx tsx src/scripts/seed.ts', { env, stdio: 'pipe' });
  process.env.DB_USER = process.env.DB_USER ?? 'jogan';
  const { createApp } = await import('../app'); const { attachSocket } = await import('../socket'); ({ pool } = await import('../db'));
  app = createApp(); server = http.createServer(app); attachSocket(server);
  await new Promise<void>((r) => server.listen(0, r)); port = (server.address() as AddressInfo).port;
});
afterAll(async () => { server?.close(); await pool?.end(); });

describe('auth', () => {
  it('rejects weak registration input', async () => {
    const r = await request(app).post('/api/auth/register').set(H).send({ name: 'A', email: 'bad', phone: '123', password: 'short' });
    expect(r.status).toBe(400); expect(r.body.fields).toBeTruthy();
  });
  it('registers, hashes password, logs in/out and invalidates session', async () => {
    const a = request.agent(app);
    const reg = await a.post('/api/auth/register').set(H).send({ name: 'নতুন গ্রাহক', email: 'new@test.dev', phone: '01712345678', password: 'Passw0rdX' });
    expect(reg.status).toBe(201);
    const [row] = (await pool.query('SELECT password_hash FROM users WHERE email = ?', ['new@test.dev']))[0];
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
    expect((await a.get('/api/auth/me')).status).toBe(200);
    const stolen = a.jar.getCookies({ domain: '127.0.0.1', path: '/', secure: false, script: false } as any);
    expect((await a.post('/api/auth/logout').set(H)).status).toBe(200);
    expect((await a.get('/api/auth/me')).status).toBe(401);
    void stolen;
  });
  it('rejects duplicate email and wrong password with generic message', async () => {
    expect((await request(app).post('/api/auth/register').set(H).send({ name: 'Dup', email: 'customer1@jogan.test', phone: '01712345678', password: 'Passw0rdX' })).status).toBe(409);
    const r = await request(app).post('/api/auth/login').set(H).send({ email: 'customer1@jogan.test', password: 'wrongpass1' });
    expect(r.status).toBe(401);
  });
  it('blocks protected routes without a session and by role', async () => {
    expect((await request(app).get('/api/cart')).status).toBe(401);
    const c = await login('customer1@jogan.test', 'Customer@12345');
    expect((await c.post('/api/products').set(H).send({})).status).toBe(403);
    expect((await c.get('/api/admin/users')).status).toBe(403);
  });
});

describe('catalog', () => {
  it('lists categories hierarchically and supports Bengali / English / partial search', async () => {
    const cats = await request(app).get('/api/categories'); expect(cats.body.categories.length).toBe(3);
    expect(cats.body.categories[0].subcategories.length).toBeGreaterThan(3);
    expect((await request(app).get('/api/products').query({ q: 'রুই' })).body.items.some((p: any) => p.name_bn === 'রুই')).toBe(true);
    expect((await request(app).get('/api/products').query({ q: 'rohu' })).body.items[0].name_en).toBe('Rohu');
    expect((await request(app).get('/api/products').query({ q: 'চিং' })).body.items.length).toBeGreaterThan(2);
    expect((await request(app).get('/api/products/suggest').query({ q: 'কা' })).body.items.length).toBeGreaterThan(0);
  });
  it('filters by price and category, sorts', async () => {
    const r = await request(app).get('/api/products').query({ category: 'fish', minPrice: 300, maxPrice: 500, sort: 'price_asc', limit: 48 });
    const prices = r.body.items.map((p: any) => p.price); expect(prices.length).toBeGreaterThan(3);
    expect(prices.every((p: number) => p >= 300 && p <= 500)).toBe(true); expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    expect((await request(app).get('/api/products').query({ category: 'duck' })).body.total).toBe(6);
  });
  it('seller CRUD is limited to own products; inventory updates are reflected publicly', async () => {
    const s1 = await login('seller1@jogan.test', 'Seller@12345'); const s2 = await login('seller2@jogan.test', 'Seller@12345');
    const created = await s1.post('/api/products').set(H).send({ nameBn: 'টেস্ট মাছ', subcategoryId: 1, price: 500, stock: 10, variants: [{ nameBn: 'কাটা', extraFee: 20 }] });
    expect(created.status).toBe(201); const pid = created.body.id;
    expect((await s2.put(`/api/products/${pid}`).set(H).send({ nameBn: 'হ্যাক', subcategoryId: 1, price: 1 })).status).toBe(403);
    expect((await s1.patch(`/api/products/${pid}/inventory`).set(H).send({ quantity: 3 })).body.quantity).toBe(3);
    expect((await request(app).get(`/api/products/${pid}`)).body.product.stock).toBe(3);
    expect((await s1.get('/api/products/manage/low-stock')).body.items.some((p: any) => p.id === pid)).toBe(true);
    expect((await s1.delete(`/api/products/${pid}`).set(H)).body.deleted).toBe(true);
  });
  it('admin manages categories dynamically', async () => {
    const adm = await login('admin@jogan.test', 'Admin@12345');
    const c = await adm.post('/api/categories').set(H).send({ nameBn: 'ডিম', slug: 'eggs', sortOrder: 9 }); expect(c.status).toBe(201);
    expect((await adm.delete(`/api/categories/${c.body.id}`).set(H)).status).toBe(200);
    expect((await adm.delete('/api/categories/1').set(H)).status).toBe(409);
  });
});

describe('cart → checkout → payment → orders', () => {
  it('validates cart quantities and computes totals server-side', async () => {
    const c = await login('customer2@jogan.test', 'Customer@12345');
    expect((await c.post('/api/cart/items').set(H).send({ productId: 1, quantity: 1.3 })).status).toBe(400);
    const r = await c.post('/api/cart/items').set(H).send({ productId: 1, quantity: 2 });
    expect(r.body.subtotal).toBe(960);
    const z = await c.get('/api/cart').query({ zoneId: 1 }); expect(z.body.deliveryFee).toBe(80); expect(z.body.total).toBe(1040);
    await c.delete('/api/cart').set(H);
  });

  it('COD checkout: stock decrements, duplicate submit is idempotent, status flow + RBAC + masking', async () => {
    const c = await login('customer1@jogan.test', 'Customer@12345');
    const before = (await request(app).get('/api/products/2')).body.product.stock;
    await c.post('/api/cart/items').set(H).send({ productId: 2, quantity: 3 });
    const key = uuid();
    const o1 = await c.post('/api/orders/checkout').set(H).send({ ...addr, idempotencyKey: key, paymentMethod: 'cod', couponCode: 'WELCOME10' });
    expect(o1.status).toBe(201); expect(o1.body.order.status).toBe('placed');
    const o2 = await c.post('/api/orders/checkout').set(H).send({ ...addr, idempotencyKey: key, paymentMethod: 'cod' });
    expect(o2.body.order.id).toBe(o1.body.order.id);
    expect((await request(app).get('/api/products/2')).body.product.stock).toBe(before - 3);
    const oid = o1.body.order.id;
    const d = (await c.get(`/api/orders/${oid}`)).body; expect(d.order.total).toBe(1560 - 156 + 80); expect(d.order.discount).toBe(156);
    const adm = await login('admin@jogan.test', 'Admin@12345'); const s1 = await login('seller1@jogan.test', 'Seller@12345'); const s2 = await login('seller2@jogan.test', 'Seller@12345');
    expect((await c.patch(`/api/manage/orders/${oid}/status`).set(H).send({ status: 'confirmed' })).status).toBe(403);
    expect((await s2.get(`/api/orders/${oid}`)).status).toBe(404);
    const sv = (await s1.get(`/api/orders/${oid}`)).body.order; expect(sv.phone).toBeNull(); expect(sv.address_line).toBeNull();
    expect((await adm.patch(`/api/manage/orders/${oid}/status`).set(H).send({ status: 'delivered' })).status).toBe(409);
    for (const s of ['confirmed', 'processing', 'preparing', 'out_for_delivery', 'delivered']) expect((await s1.patch(`/api/manage/orders/${oid}/status`).set(H).send({ status: s })).status).toBe(200);
    const done = (await c.get(`/api/orders/${oid}`)).body; expect(done.order.status).toBe('delivered'); expect(done.order.payment_status).toBe('paid'); expect(done.history.length).toBe(6);
    // verified-purchase reviews
    expect((await c.post('/api/products/3/reviews').set(H).send({ orderItemId: done.items[0].id, rating: 5 })).status).toBe(403);
    expect((await c.post('/api/products/2/reviews').set(H).send({ orderItemId: done.items[0].id, rating: 5, comment: 'দারুণ' })).status).toBe(201);
    expect((await c.post('/api/products/2/reviews').set(H).send({ orderItemId: done.items[0].id, rating: 4 })).status).toBe(409);
    expect((await request(app).get('/api/products/2')).body.product.avg_rating).toBe(5);
    expect((await c.get(`/api/orders/${oid}/invoice`)).body.company.name).toContain('JOGAN');
  });

  it('never oversells under concurrent checkouts', async () => {
    const adm = await login('admin@jogan.test', 'Admin@12345');
    await adm.patch('/api/products/5/inventory').set(H).send({ quantity: 5 });
    const names = ['customer1@jogan.test', 'customer2@jogan.test'];
    const agents = await Promise.all(names.map((n) => login(n, 'Customer@12345')));
    await Promise.all(agents.map((a) => a.delete('/api/cart').set(H)));
    await Promise.all(agents.map((a) => a.post('/api/cart/items').set(H).send({ productId: 5, quantity: 3 })));
    const res = await Promise.all(agents.map((a) => a.post('/api/orders/checkout').set(H).send({ ...addr, idempotencyKey: uuid(), paymentMethod: 'cod' })));
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await request(app).get('/api/products/5')).body.product.stock).toBe(2);
  });

  it('sandbox payment: wrong PIN rejected, success verified server-side, no double processing, cancel restocks', async () => {
    const c = await login('customer1@jogan.test', 'Customer@12345');
    const stock0 = (await request(app).get('/api/products/6')).body.product.stock;
    await c.post('/api/cart/items').set(H).send({ productId: 6, quantity: 2 });
    const o = await c.post('/api/orders/checkout').set(H).send({ ...addr, idempotencyKey: uuid(), paymentMethod: 'bkash' });
    expect(o.body.order.status).toBe('pending_payment'); expect(o.body.payment.sandbox).toBe(true);
    const ref = o.body.payment.ref; const oid = o.body.order.id;
    const adm = await login('admin@jogan.test', 'Admin@12345');
    expect((await adm.patch(`/api/manage/orders/${oid}/status`).set(H).send({ status: 'confirmed' })).status).toBe(409);
    expect((await c.post(`/api/payments/sandbox/${ref}/confirm`).set(H).send({ wallet: '01700000000', pin: '0000' })).status).toBe(401);
    expect((await c.post(`/api/payments/orders/${oid}/verify`).set(H)).body.verified).toBe(false);
    const ok = await c.post(`/api/payments/sandbox/${ref}/confirm`).set(H).send({ wallet: '01700000000', pin: '1234' });
    expect(ok.body.status).toBe('paid');
    const again = await c.post(`/api/payments/sandbox/${ref}/confirm`).set(H).send({ wallet: '01700000000', pin: '1234' });
    expect(again.body.status).toBe('paid');
    const [[cnt]] = await pool.query('SELECT COUNT(*) n FROM sandbox_transactions WHERE provider_ref = ?', [ref]); expect(cnt.n).toBe(1);
    const d = (await c.get(`/api/orders/${oid}`)).body; expect(d.order.status).toBe('placed'); expect(d.payment.status).toBe('paid'); expect(d.payment.transaction_id).toMatch(/^SBX/);
    expect((await c.post(`/api/payments/orders/${oid}/verify`).set(H)).body.verified).toBe(true);
    // forged webhook is rejected
    expect((await request(app).post('/api/payments/webhook/callback').send({ ref, trxId: 'FORGED123', amount: 1, status: 'success', signature: 'a'.repeat(64) })).status).toBe(401);
    // cancel → stock restored, refund pending
    expect((await c.post(`/api/orders/${oid}/cancel`).set(H).send({})).status).toBe(200);
    expect((await request(app).get('/api/products/6')).body.product.stock).toBe(stock0);
    expect((await c.get(`/api/orders/${oid}`)).body.order.payment_status).toBe('refund_pending');
  });

  it('expires unpaid online orders and releases stock', async () => {
    const c = await login('customer2@jogan.test', 'Customer@12345');
    const stock0 = (await request(app).get('/api/products/7')).body.product.stock;
    await c.delete('/api/cart').set(H);
    await c.post('/api/cart/items').set(H).send({ productId: 7, quantity: 1 });
    const o = await c.post('/api/orders/checkout').set(H).send({ ...addr, idempotencyKey: uuid(), paymentMethod: 'nagad' });
    await pool.query("UPDATE orders SET created_at = created_at - INTERVAL 2 HOUR WHERE id = ?", [o.body.order.id]);
    const { expireUnpaidOrders } = await import('../services/orders'); expect(await expireUnpaidOrders(30)).toBeGreaterThanOrEqual(1);
    expect((await c.get(`/api/orders/${o.body.order.id}`)).body.order.status).toBe('cancelled');
    expect((await request(app).get('/api/products/7')).body.product.stock).toBe(stock0);
  });
});

describe('real-time messaging', () => {
  it('delivers messages over Socket.IO, stores history, tracks unread/read, and enforces participation', async () => {
    const cust = await login('customer1@jogan.test', 'Customer@12345'); const seller = await login('seller1@jogan.test', 'Seller@12345'); const other = await login('customer2@jogan.test', 'Customer@12345');
    const cookieOf = async (email: string, pw: string) => { const r = await request(app).post('/api/auth/login').set(H).send({ email, password: pw }); return (r.headers['set-cookie'] as unknown as string[])[0].split(';')[0]; };
    const [cc, sc] = await Promise.all([cookieOf('customer1@jogan.test', 'Customer@12345'), cookieOf('seller1@jogan.test', 'Seller@12345')]);
    expect(await new Promise((res) => { const s = ioc(`http://127.0.0.1:${port}`); s.on('connect_error', (e) => { s.close(); res(e.message); }); })).toBe('UNAUTHENTICATED');

    const conv = await cust.post('/api/conversations').set(H).send({ kind: 'product', productId: 1 }); expect(conv.status).toBe(201); const cid = conv.body.id;
    expect((await cust.post('/api/conversations').set(H).send({ kind: 'product', productId: 1 })).body.id).toBe(cid);     // no duplicates
    const sSock = ioc(`http://127.0.0.1:${port}`, { extraHeaders: { cookie: sc } }); const cSock = ioc(`http://127.0.0.1:${port}`, { extraHeaders: { cookie: cc } });
    await Promise.all([new Promise((r) => sSock.on('connect', () => r(0))), new Promise((r) => cSock.on('connect', () => r(0)))]);
    const got = new Promise<any>((r) => sSock.on('message:new', r));
    const ack: any = await new Promise((r) => cSock.emit('message:send', { conversationId: cid, body: 'রুই মাছ কি আজ তাজা?', clientId: 'x1' }, r));
    expect(ack.ok).toBe(true); expect((await got).body).toBe('রুই মাছ কি আজ তাজা?');
    expect((await seller.get('/api/conversations')).body.conversations[0].unread).toBe(1);
    const receipt = new Promise<any>((r) => cSock.on('message:read', r));
    sSock.emit('message:read', { conversationId: cid }); expect((await receipt).userId).toBeGreaterThan(0);
    expect((await seller.get('/api/conversations')).body.unread).toBe(0);
    expect((await cust.get(`/api/conversations/${cid}/messages`)).body.messages.length).toBe(1);
    // outsiders cannot read or write; non-participant sockets get an error ack
    expect((await other.get(`/api/conversations/${cid}/messages`)).status).toBe(404);
    expect((await other.post(`/api/conversations/${cid}/messages`).set(H).send({ body: 'hi' })).status).toBe(404);
    expect(((await (await import('../services/chat')).history({ id: 1, role: 'admin', name: 'a', email: 'a', phone: null }, cid)).messages.length)).toBe(1);   // admin moderation read
    sSock.close(); cSock.close();
  });
});
