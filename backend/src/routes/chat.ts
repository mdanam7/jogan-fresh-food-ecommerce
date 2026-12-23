import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';
import { id } from '../utils/validators';
import { history, listConversations, markRead, sendMessage, startConversation, unreadTotal } from '../services/chat';
import { query } from '../db';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => res.json({ conversations: await listConversations(req.user!), unread: await unreadTotal(req.user!.id) })));
router.get('/unread', asyncHandler(async (req, res) => res.json({ unread: await unreadTotal(req.user!.id) })));

router.post('/', asyncHandler(async (req, res) => {
  const b = z.object({ kind: z.enum(['product', 'order', 'support']), productId: id.optional(), orderId: id.optional(), message: z.string().trim().max(2000).optional() })
    .refine((v) => (v.kind === 'product' ? !!v.productId : v.kind === 'order' ? !!v.orderId : true), 'প্রয়োজনীয় তথ্য নেই').parse(req.body);
  const cid = await startConversation(req.user!, b);
  if (b.message) await sendMessage(req.user!, cid, b.message);
  res.status(201).json({ id: cid });
}));

router.get('/:id/messages', asyncHandler(async (req, res) => {
  const before = req.query.before ? id.parse(req.query.before) : undefined;
  res.json(await history(req.user!, id.parse(req.params.id), before));
}));
router.post('/:id/messages', asyncHandler(async (req, res) => {
  const b = z.object({ body: z.string() }).parse(req.body);
  res.status(201).json(await sendMessage(req.user!, id.parse(req.params.id), b.body));   // REST fallback if the socket is down
}));
router.post('/:id/read', asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  await history(req.user!, cid);          // access check
  res.json({ lastReadMessageId: await markRead(req.user!, cid) });
}));

/** Admin moderation: every conversation (read-only unless admin is a participant) */
export const adminChatRouter = Router();
adminChatRouter.get('/', asyncHandler(async (req, res) => {
  const items = await query(`SELECT c.id, c.type, c.subject, c.last_message_at, u.name AS customer_name, (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) AS message_count
    FROM conversations c JOIN users u ON u.id = c.created_by ORDER BY c.last_message_at DESC LIMIT 100`);
  res.json({ items });
}));
export default router;
