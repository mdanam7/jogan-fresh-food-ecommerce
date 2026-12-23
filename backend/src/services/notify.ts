import { exec, Q, pool } from '../db';
import { emitToUser } from './realtime';

export async function notify(userId: number, type: string, title: string, body?: string, link?: string, c: Q = pool) {
  const r = await exec('INSERT INTO notifications(user_id,type,title,body,link) VALUES(?,?,?,?,?)', [userId, type, title, body ?? null, link ?? null], c);
  emitToUser(userId, 'notification:new', { id: r.insertId, type, title, body, link, is_read: 0, created_at: new Date().toISOString() });
}
