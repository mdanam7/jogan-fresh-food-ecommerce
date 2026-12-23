import { PoolConnection } from 'mysql2/promise';
import { exec, one, query, tx } from '../db';
import { AuthUser } from '../middleware/auth';
import { forbidden, HttpError, notFound } from '../utils/errors';
import { emitToUser, isOnline } from './realtime';
import { notify } from './notify';

export interface StartInput { kind: 'product' | 'order' | 'support'; productId?: number; orderId?: number }

async function adminIds(c?: PoolConnection) {
  return (await query<any>("SELECT id FROM users WHERE role = 'admin' AND is_active = 1", [], c)).map((r) => r.id as number);
}

/** Customers start conversations; participants are decided server-side (never taken from the client). */
export async function startConversation(user: AuthUser, input: StartInput) {
  if (user.role !== 'customer') throw forbidden('শুধু গ্রাহক নতুন কথোপকথন শুরু করতে পারেন');
  return tx(async (c) => {
    let subject = 'সাধারণ সহায়তা'; let participants: number[] = []; let productId: number | null = null; let orderId: number | null = null;
    if (input.kind === 'product') {
      const p = await one<any>('SELECT id, name_bn, seller_id FROM products WHERE id = ?', [input.productId], c);
      if (!p) throw notFound('পণ্য পাওয়া যায়নি');
      productId = p.id; subject = `পণ্য: ${p.name_bn}`;
      participants = p.seller_id ? [p.seller_id] : await adminIds(c);
    } else if (input.kind === 'order') {
      const o = await one<any>('SELECT id, order_number FROM orders WHERE id = ? AND user_id = ?', [input.orderId, user.id], c);
      if (!o) throw notFound('অর্ডার পাওয়া যায়নি');
      orderId = o.id; subject = `অর্ডার: ${o.order_number}`; participants = await adminIds(c);
    } else participants = await adminIds(c);
    if (!participants.length) throw new HttpError(503, 'এই মুহূর্তে সহায়তা দল পাওয়া যাচ্ছে না');

    const ex = await one<any>('SELECT id FROM conversations WHERE created_by = ? AND type = ? AND product_id <=> ? AND order_id <=> ? LIMIT 1', [user.id, input.kind, productId, orderId], c);
    if (ex) return ex.id as number;
    const r = await exec('INSERT INTO conversations(type,subject,product_id,order_id,created_by) VALUES(?,?,?,?,?)', [input.kind, subject, productId, orderId, user.id], c);
    for (const uid of [user.id, ...participants]) await exec('INSERT IGNORE INTO conversation_participants(conversation_id,user_id) VALUES(?,?)', [r.insertId, uid], c);
    return r.insertId;
  });
}

export async function participantIds(conversationId: number): Promise<number[]> {
  return (await query<any>('SELECT user_id FROM conversation_participants WHERE conversation_id = ?', [conversationId])).map((r) => r.user_id);
}

/** Participants may read/write; admins may read any conversation (moderation). */
export async function assertAccess(user: AuthUser, conversationId: number, write = false) {
  const isPart = !!(await one('SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?', [conversationId, user.id]));
  if (isPart) return;
  if (!write && user.role === 'admin' && (await one('SELECT 1 FROM conversations WHERE id = ?', [conversationId]))) return;
  throw notFound('কথোপকথন পাওয়া যায়নি');
}

export async function sendMessage(user: AuthUser, conversationId: number, body: string) {
  const text = body.trim();
  if (!text || text.length > 2000) throw new HttpError(400, 'বার্তা ১–২০০০ অক্ষরের মধ্যে হতে হবে');
  await assertAccess(user, conversationId, true);
  const r = await exec('INSERT INTO messages(conversation_id,sender_id,body) VALUES(?,?,?)', [conversationId, user.id, text]);
  await exec('UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?', [conversationId]);
  await exec('UPDATE conversation_participants SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ?', [r.insertId, conversationId, user.id]);
  const m = (await one<any>('SELECT id, conversation_id, sender_id, body, created_at FROM messages WHERE id = ?', [r.insertId]))!;
  const conv = (await one<any>('SELECT subject FROM conversations WHERE id = ?', [conversationId]))!;
  for (const uid of await participantIds(conversationId)) {
    emitToUser(uid, 'message:new', { ...m, sender_name: user.name });
    if (uid !== user.id && !isOnline(uid)) await notify(uid, 'message', `নতুন বার্তা — ${user.name}`, text.slice(0, 100), `/messages?c=${conversationId}`);
  }
  void conv;
  return m;
}

export async function markRead(user: AuthUser, conversationId: number) {
  const last = (await one<any>('SELECT IFNULL(MAX(id),0) m FROM messages WHERE conversation_id = ?', [conversationId]))!.m;
  const r = await exec('UPDATE conversation_participants SET last_read_message_id = GREATEST(last_read_message_id, ?) WHERE conversation_id = ? AND user_id = ?', [last, conversationId, user.id]);
  if (!r.affectedRows) return null;
  for (const uid of await participantIds(conversationId)) if (uid !== user.id) emitToUser(uid, 'message:read', { conversationId, userId: user.id, lastReadMessageId: last });
  return last as number;
}

export async function listConversations(user: AuthUser) {
  const convs = await query<any>(`
    SELECT c.id, c.type, c.subject, c.product_id, c.order_id, c.last_message_at,
      IFNULL(cp.last_read_message_id,0) AS last_read,
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.id > IFNULL(cp.last_read_message_id,0) AND m.sender_id <> ?) AS unread,
      (SELECT body FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_body
    FROM conversations c JOIN conversation_participants cp ON cp.conversation_id = c.id AND cp.user_id = ? ORDER BY c.last_message_at DESC LIMIT 100`, [user.id, user.id]);
  if (!convs.length) return [];
  const parts = await query<any>(`SELECT cp.conversation_id, u.id, u.name, u.role, cp.last_read_message_id FROM conversation_participants cp JOIN users u ON u.id = cp.user_id WHERE cp.conversation_id IN (?)`, [convs.map((c) => c.id)]);
  return convs.map((c) => ({ ...c, participants: parts.filter((p) => p.conversation_id === c.id && p.id !== user.id).map((p) => ({ id: p.id, name: p.name, role: p.role, online: isOnline(p.id), last_read_message_id: p.last_read_message_id })) }));
}

export async function history(user: AuthUser, conversationId: number, before?: number) {
  await assertAccess(user, conversationId);
  const rows = await query<any>(`SELECT m.id, m.conversation_id, m.sender_id, u.name AS sender_name, m.body, m.created_at FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.conversation_id = ? ${before ? 'AND m.id < ?' : ''} ORDER BY m.id DESC LIMIT 50`, before ? [conversationId, before] : [conversationId]);
  const parts = await query<any>('SELECT user_id, last_read_message_id FROM conversation_participants WHERE conversation_id = ?', [conversationId]);
  return { messages: rows.reverse(), reads: parts, hasMore: rows.length === 50 };
}

export async function unreadTotal(userId: number) {
  return (await one<any>(`SELECT COUNT(*) n FROM messages m JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ?
    WHERE m.id > cp.last_read_message_id AND m.sender_id <> ?`, [userId, userId]))!.n as number;
}
