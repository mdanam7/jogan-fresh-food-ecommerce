import { Router } from 'express';
import { exec, query } from '../db';
import { authenticate } from '../middleware/auth';
import { asyncHandler, notFound } from '../utils/errors';
import { id } from '../utils/validators';

const router = Router();
router.use(authenticate);
router.get('/', asyncHandler(async (req, res) => {
  const items = await query(`SELECT p.id, p.name_bn, p.name_en, p.price, p.price_unit, p.avg_rating, p.review_count, p.status, i.quantity AS stock, (p.status='active' AND i.quantity>0) AS available,
    (SELECT url FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, id LIMIT 1) AS image
    FROM wishlists w JOIN products p ON p.id = w.product_id JOIN inventory i ON i.product_id = p.id WHERE w.user_id = ? AND p.status <> 'archived' ORDER BY w.id DESC`, [req.user!.id]);
  res.json({ items });
}));
router.post('/:productId', asyncHandler(async (req, res) => {
  try { await exec('INSERT INTO wishlists(user_id,product_id) VALUES(?,?)', [req.user!.id, id.parse(req.params.productId)]); }
  catch (e: any) { if (e.code === 'ER_NO_REFERENCED_ROW_2') throw notFound('পণ্য পাওয়া যায়নি'); if (e.code !== 'ER_DUP_ENTRY') throw e; }
  res.status(201).json({ ok: true });
}));
router.delete('/:productId', asyncHandler(async (req, res) => {
  await exec('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?', [req.user!.id, id.parse(req.params.productId)]);
  res.json({ ok: true });
}));
export default router;
