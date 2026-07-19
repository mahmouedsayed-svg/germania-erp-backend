// ============================================================
// Germania-ERP — العملاء (CRM أساسي)
// ============================================================
import { Router, Request, Response } from 'express';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';

const router = Router();

router.get('/', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  const result = q
    ? await pool.query(
        `SELECT * FROM customers WHERE name ILIKE $1 OR phone ILIKE $1 ORDER BY created_at DESC LIMIT 50`,
        [`%${q}%`]
      )
    : await pool.query(`SELECT * FROM customers ORDER BY created_at DESC LIMIT 50`);
  res.json(result.rows);
}));

router.post(
  '/',
  requireAuth,
  validateBody([{ field: 'name', required: true, type: 'string' }]),
  asyncHandler(async (req: Request, res: Response) => {
    const { name, phone, isCompany, taxId } = req.body;
    const result = await pool.query(
      `INSERT INTO customers (name, phone, is_company, tax_id) VALUES ($1,$2,$3,$4) RETURNING *`,
      [name, phone || null, !!isCompany, taxId || null]
    );
    res.status(201).json(result.rows[0]);
  })
);

/** أكتر العملاء شراءً (مفيد لبرنامج ولاء بسيط لاحقاً) */
router.get('/top', requireAuth, asyncHandler(async (_req: Request, res: Response) => {
  const result = await pool.query(`
    SELECT c.id, c.name, c.phone, COUNT(i.id) AS invoices_count, COALESCE(SUM(i.total_amount),0) AS total_spent
    FROM customers c
    JOIN invoices i ON i.customer_id = c.id
    GROUP BY c.id
    ORDER BY total_spent DESC
    LIMIT 20
  `);
  res.json(result.rows);
}));

export default router;
