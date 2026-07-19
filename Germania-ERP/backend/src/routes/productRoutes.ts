// ============================================================
// Germania-ERP — مسارات المنتجات (لبحث الكاشير عن الأصناف)
// ============================================================
import { Router, Request, Response } from 'express';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

/** GET /api/products — كل الأصناف (تُستخدم لبناء كتالوج محلي أوفلاين في الفرونت إند) */
router.get('/', requireAuth, asyncHandler(async (_req: Request, res: Response) => {
  const result = await pool.query(
    `SELECT id, sku, name, brand, viscosity, unit, sale_price, stock_qty
     FROM products WHERE is_active = true ORDER BY name`
  );
  res.json(result.rows);
}));

/** GET /api/products/search?q=... — بحث سريع بالاسم أو الماركة أو الـ SKU */
router.get('/search', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json([]);

  const result = await pool.query(
    `SELECT id, sku, name, brand, viscosity, unit, sale_price, stock_qty
     FROM products
     WHERE is_active = true AND (name ILIKE $1 OR brand ILIKE $1 OR sku ILIKE $1)
     ORDER BY name LIMIT 30`,
    [`%${q}%`]
  );
  res.json(result.rows);
}));

export default router;
