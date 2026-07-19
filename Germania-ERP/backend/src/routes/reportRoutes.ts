// ============================================================
// Germania-ERP — التقارير (مبيعات، أرباح، أكتر الأصناف مبيعاً)
// ============================================================
import { Router, Request, Response } from 'express';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

/** GET /api/reports/sales-summary?from=2025-01-01&to=2025-01-31&branchId=... */
router.get('/sales-summary', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const { from, to, branchId } = req.query as { from?: string; to?: string; branchId?: string };

  const conditions: string[] = ['status = \'synced\''];
  const params: any[] = [];

  if (from) { params.push(from); conditions.push(`created_offline_at >= $${params.length}`); }
  if (to)   { params.push(to);   conditions.push(`created_offline_at <= $${params.length}`); }
  if (branchId) { params.push(branchId); conditions.push(`branch_id = $${params.length}`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const summary = await pool.query(
    `SELECT COUNT(*) AS invoices_count, COALESCE(SUM(total_amount),0) AS total_sales,
            COALESCE(SUM(discount_amount),0) AS total_discounts
     FROM invoices ${where}`,
    params
  );

  res.json(summary.rows[0]);
}));

/** GET /api/reports/top-products — أكتر الأصناف مبيعاً (بالكمية والقيمة) */
router.get('/top-products', requireAuth, asyncHandler(async (_req: Request, res: Response) => {
  const result = await pool.query(`
    SELECT p.id, p.name, p.brand, SUM(ii.qty) AS total_qty_sold, SUM(ii.line_total) AS total_revenue
    FROM invoice_items ii
    JOIN products p ON p.id = ii.product_id
    GROUP BY p.id
    ORDER BY total_revenue DESC
    LIMIT 20
  `);
  res.json(result.rows);
}));

/** GET /api/reports/profit-estimate — تقدير الربح (سعر البيع - سعر التكلفة) لكل الفواتير */
router.get('/profit-estimate', requireAuth, asyncHandler(async (_req: Request, res: Response) => {
  const result = await pool.query(`
    SELECT
      COALESCE(SUM(ii.line_total), 0) AS total_revenue,
      COALESCE(SUM(p.cost_price * ii.qty), 0) AS total_cost,
      COALESCE(SUM(ii.line_total) - SUM(p.cost_price * ii.qty), 0) AS estimated_profit
    FROM invoice_items ii
    JOIN products p ON p.id = ii.product_id
  `);
  res.json(result.rows[0]);
}));

export default router;
