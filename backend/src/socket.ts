import { Server } from 'socket.io';
import http from 'http';
import { parseCookie } from 'cookie';
import { env } from './config/env';
import { COOKIE, userFromToken } from './middleware/auth';
import { connectUser, disconnectUser, emitToUser, setIO } from './services/realtime';
import { assertAccess, markRead, participantIds, sendMessage } from './services/chat';
import { query } from './db';
import { logger } from './utils/logger';

async function peers(userId: number) {
  return (await query<any>(`SELECT DISTINCT b.user_id FROM conversation_participants a JOIN conversation_participants b ON a.conversation_id = b.conversation_id AND b.user_id <> a.user_id WHERE a.user_id = ?`, [userId])).map((r) => r.user_id as number);
}

export function attachSocket(server: http.Server) {
  const io = new Server(server, { cors: { origin: env.clientUrl, credentials: true }, maxHttpBufferSize: 16 * 1024 });
  setIO(io);

  io.use(async (socket, next) => {       // authenticate from the httpOnly cookie
    const token = parseCookie(socket.handshake.headers.cookie ?? '')[COOKIE];
    const u = await userFromToken(token);
    if (!u) return next(new Error('UNAUTHENTICATED'));
    socket.data.user = u; next();
  });

  io.on('connection', async (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    try { if (connectUser(user.id)) for (const p of await peers(user.id)) emitToUser(p, 'presence', { userId: user.id, online: true }); } catch (e) { logger.warn('presence: ' + e); }

    let sent: number[] = [];      // per-socket flood control: 20 messages / 10 s
    socket.on('message:send', async (data: { conversationId: number; body: string; clientId?: string }, ack?: (r: any) => void) => {
      try {
        const now = Date.now(); sent = sent.filter((t) => now - t < 10000);
        if (sent.length >= 20) throw new Error('অনেক দ্রুত বার্তা পাঠানো হচ্ছে');
        sent.push(now);
        const m = await sendMessage(user, Number(data?.conversationId), String(data?.body ?? ''));
        ack?.({ ok: true, message: m, clientId: data?.clientId });
      } catch (e: any) { ack?.({ ok: false, error: e.message || 'বার্তা পাঠানো যায়নি', clientId: data?.clientId }); }
    });
    socket.on('message:read', async (data: { conversationId: number }) => { try { await markRead(user, Number(data?.conversationId)); } catch { /* ignore */ } });
    socket.on('typing', async (data: { conversationId: number; typing: boolean }) => {
      try {
        const cid = Number(data?.conversationId); await assertAccess(user, cid, true);
        for (const uid of await participantIds(cid)) if (uid !== user.id) emitToUser(uid, 'typing', { conversationId: cid, userId: user.id, name: user.name, typing: !!data.typing });
      } catch { /* ignore */ }
    });
    socket.on('disconnect', async () => {
      try { if (disconnectUser(user.id)) for (const p of await peers(user.id)) emitToUser(p, 'presence', { userId: user.id, online: false }); } catch (e) { logger.warn('presence: ' + e); }
    });
  });
  logger.info('Socket.IO ready');
  return io;
}
