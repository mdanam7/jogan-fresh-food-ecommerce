import { Router } from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env';
import { exec, one } from '../db';
import { authenticate } from '../middleware/auth';
import { asyncHandler, bad, HttpError, notFound } from '../utils/errors';
import { id } from '../utils/validators';
import { createPaymentSession, handleGatewayCallback, payloadString, sign, verifyWithProvider } from '../services/payments';

const router = Router();
router.use(authenticate);

async function ownPayment(userId: number, role: string, orderId: number) {
  const p = await one<any>('SELECT p.*, o.user_id FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.order_id = ?', [orderId]);
  if (!p || (p.user_id !== userId && role !== 'admin')) throw notFound('পেমেন্ট পাওয়া যায়নি');
  return p;
}

/** (Re)start payment for an unpaid online order */
router.post('/orders/:id/session', asyncHandler(async (req, res) => {
  await ownPayment(req.user!.id, req.user!.role, id.parse(req.params.id));
  res.json(await createPaymentSession(id.parse(req.params.id), req.user!.id));
}));
router.post('/orders/:id/verify', asyncHandler(async (req, res) => {
  const oid = id.parse(req.params.id); await ownPayment(req.user!.id, req.user!.role, oid);
  res.json(await verifyWithProvider(oid));
}));

/* ======================  SANDBOX GATEWAY (test mode only — no real money)  ====================== */
const sandboxLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: env.isTest ? 1000 : 15, message: { error: 'RATE_LIMIT', message: 'অনেকবার ভুল চেষ্টা, কিছুক্ষণ পর আবার চেষ্টা করুন' } });

async function sessionFor(req: any) {
  const p = await one<any>(`SELECT p.*, o.order_number, o.user_id, o.status AS order_status, o.id AS oid FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.provider_ref = ?`, [req.params.ref]);
  if (!p || p.user_id !== req.user.id) throw notFound('পেমেন্ট সেশন পাওয়া যায়নি');
  return p;
}
router.get('/sandbox/:ref', asyncHandler(async (req, res) => {
  const p = await sessionFor(req);
  res.json({ sandbox: true, provider: p.method, amount: p.amount, orderNumber: p.order_number, orderId: p.oid, status: p.status, orderStatus: p.order_status,
    testWallet: env.sandbox.wallet, testPinHint: 'টেস্ট PIN: ' + env.sandbox.pin });
}));

router.post('/sandbox/:ref/confirm', sandboxLimiter, asyncHandler(async (req, res) => {
  const p = await sessionFor(req);
  const b = z.object({ wallet: z.string().trim().max(20), pin: z.string().trim().max(12) }).parse(req.body);
  if (p.status === 'paid') return res.json({ status: 'paid', orderId: p.oid });
  const okWallet = crypto.timingSafeEqual(Buffer.from(b.wallet.padEnd(20)), Buffer.from(env.sandbox.wallet.padEnd(20)));
  const okPin = crypto.timingSafeEqual(Buffer.from(b.pin.padEnd(12)), Buffer.from(env.sandbox.pin.padEnd(12)));
  if (!(okWallet && okPin)) throw new HttpError(401, 'ওয়ালেট নম্বর বা PIN সঠিক নয় (সেন্ডবক্স টেস্ট তথ্য ব্যবহার করুন)', 'SANDBOX_AUTH');
  // provider records its own transaction, then notifies the merchant with a signed callback
  const trxId = `SBX${p.method.toUpperCase().slice(0, 2)}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const amount = Number(p.amount);
  await exec("INSERT INTO sandbox_transactions(trx_id,provider_ref,amount,status) VALUES(?,?,?,'success')", [trxId, p.provider_ref, amount]);
  const payload = { ref: p.provider_ref, trxId, amount, status: 'success' as const };
  await handleGatewayCallback(payload, sign(payloadString(payload)));
  res.json({ status: 'paid', orderId: p.oid, transactionId: trxId });
}));

router.post('/sandbox/:ref/cancel', asyncHandler(async (req, res) => {
  const p = await sessionFor(req);
  if (p.status === 'paid') throw bad('পেমেন্ট ইতিমধ্যে সম্পন্ন হয়েছে');
  const payload = { ref: p.provider_ref, trxId: `SBXFAIL${crypto.randomBytes(4).toString('hex').toUpperCase()}`, amount: Number(p.amount), status: 'failed' as const };
  await handleGatewayCallback(payload, sign(payloadString(payload)));
  res.json({ status: 'failed', orderId: p.oid });
}));

export default router;

/** Webhook entry for a real provider (signature-verified). Mounted without cookie auth. */
export const webhookRouter = Router();
webhookRouter.post('/callback', asyncHandler(async (req, res) => {
  const b = z.object({ ref: z.string().length(32), trxId: z.string().min(4).max(64), amount: z.coerce.number().positive(), status: z.enum(['success', 'failed']), signature: z.string().min(32).max(128) }).parse(req.body);
  const r = await handleGatewayCallback({ ref: b.ref, trxId: b.trxId, amount: b.amount, status: b.status }, b.signature);
  res.json({ ok: true, duplicate: r.duplicate });
}));
