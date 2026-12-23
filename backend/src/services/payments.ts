import crypto from 'crypto';
import { env } from '../config/env';
import { exec, one, tx } from '../db';
import { HttpError, notFound } from '../utils/errors';
import { addHistory } from './orders';
import { notify } from './notify';

/**
 * PAYMENT ARCHITECTURE
 *  - createPaymentSession: merchant side. Returns a redirect to the provider's hosted page. (Real bKash/Nagad/card adapters
 *    replace the sandbox provider here; they need merchant credentials, which must live only in server env vars.)
 *  - The provider (here: the SANDBOX gateway in routes/payments.ts) reports the outcome via a server-signed callback.
 *  - handleGatewayCallback: verifies HMAC signature, amount and state, then marks paid exactly once (idempotent).
 *  - verifyWithProvider: server-to-server lookup of the provider's own ledger — never trusts the browser.
 * The sandbox never reports success unless the correct sandbox wallet number + PIN were entered.
 */
export const sign = (payload: string) => crypto.createHmac('sha256', env.gatewaySecret).update(payload).digest('hex');
export const payloadString = (p: { ref: string; trxId: string; amount: number; status: string }) => `${p.ref}|${p.trxId}|${p.amount.toFixed(2)}|${p.status}`;

export async function createPaymentSession(orderId: number, userId: number) {
  const p = await one<any>(`SELECT p.provider_ref, p.status, p.method, o.status AS order_status FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.order_id = ? AND o.user_id = ?`, [orderId, userId]);
  if (!p) throw notFound('পেমেন্ট পাওয়া যায়নি');
  if (p.status === 'paid') throw new HttpError(409, 'এই অর্ডারের পেমেন্ট ইতিমধ্যে সম্পন্ন হয়েছে');
  if (p.order_status !== 'pending_payment') throw new HttpError(409, 'এই অর্ডারে এখন পেমেন্ট করা যাবে না');
  if (p.status === 'failed') await exec("UPDATE payments SET status = 'pending' WHERE order_id = ?", [orderId]);   // allow retry within the window
  return { method: p.method, ref: p.provider_ref, redirectUrl: `/pay/sandbox/${p.provider_ref}`, sandbox: true };
}

export async function handleGatewayCallback(payload: { ref: string; trxId: string; amount: number; status: 'success' | 'failed' }, signature: string) {
  const expected = Buffer.from(sign(payloadString(payload)), 'hex'); const got = Buffer.from(signature || '', 'hex');
  if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) throw new HttpError(401, 'পেমেন্ট সিগনেচার সঠিক নয়', 'BAD_SIGNATURE');

  const result = await tx(async (c) => {
    const p = await one<any>('SELECT * FROM payments WHERE provider_ref = ? FOR UPDATE', [payload.ref], c);
    if (!p) throw notFound('পেমেন্ট পাওয়া যায়নি');
    if (p.status === 'paid') return { duplicate: true, orderId: p.order_id, paid: true };      // idempotent: no double processing
    const o = await one<any>('SELECT * FROM orders WHERE id = ? FOR UPDATE', [p.order_id], c);
    if (o.status !== 'pending_payment') throw new HttpError(409, 'অর্ডারটি আর পেমেন্টের অপেক্ষায় নেই');
    if (payload.status === 'failed') {
      await exec("UPDATE payments SET status = 'failed' WHERE id = ?", [p.id], c);
      await exec("UPDATE orders SET payment_status = 'failed' WHERE id = ?", [o.id], c);
      return { duplicate: false, orderId: o.id, paid: false, userId: o.user_id, number: o.order_number };
    }
    if (Math.abs(Number(p.amount) - payload.amount) > 0.001 || Math.abs(Number(o.total) - payload.amount) > 0.001) throw new HttpError(400, 'পেমেন্টের পরিমাণ মেলেনি', 'AMOUNT_MISMATCH');
    await exec("UPDATE payments SET status = 'paid', transaction_id = ?, verified_at = UTC_TIMESTAMP() WHERE id = ?", [payload.trxId, p.id], c);
    await exec("UPDATE orders SET status = 'placed', payment_status = 'paid' WHERE id = ?", [o.id], c);
    await addHistory(c, o.id, 'placed', o.user_id, `পেমেন্ট সম্পন্ন (TrxID: ${payload.trxId})`);
    return { duplicate: false, orderId: o.id, paid: true, userId: o.user_id, number: o.order_number };
  });
  if (!result.duplicate && result.userId) {
    if (result.paid) await notify(result.userId, 'payment', `পেমেন্ট সফল — অর্ডার ${result.number}`, undefined, `/orders/${result.orderId}`);
    else await notify(result.userId, 'payment', `পেমেন্ট ব্যর্থ — অর্ডার ${result.number}`, 'আবার চেষ্টা করুন', `/orders/${result.orderId}`);
  }
  return result;
}

/** Server-to-server verification against the provider's ledger. */
export async function verifyWithProvider(orderId: number) {
  const p = await one<any>('SELECT * FROM payments WHERE order_id = ?', [orderId]);
  if (!p) throw notFound('পেমেন্ট পাওয়া যায়নি');
  if (p.method === 'cod') return { status: p.status, verified: p.status === 'paid' };
  const trx = await one<any>("SELECT * FROM sandbox_transactions WHERE provider_ref = ? AND status = 'success' ORDER BY created_at DESC LIMIT 1", [p.provider_ref]);
  if (trx && p.status !== 'paid' && Math.abs(Number(trx.amount) - Number(p.amount)) < 0.001) {
    await handleGatewayCallback({ ref: p.provider_ref, trxId: trx.trx_id, amount: Number(trx.amount), status: 'success' }, sign(payloadString({ ref: p.provider_ref, trxId: trx.trx_id, amount: Number(trx.amount), status: 'success' })));
  }
  const fresh = await one<any>('SELECT status, transaction_id FROM payments WHERE order_id = ?', [orderId]);
  return { status: fresh.status, verified: fresh.status === 'paid' && !!trx, transactionId: fresh.transaction_id };
}
