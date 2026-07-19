// ============================================================
// Germania-ERP — طلبات التوريد (يدوي + اقتراح تلقائي أسبوعي/شهري)
// ============================================================
import { Router, Request, Response } from 'express';
import { pool } from '../db/pool';
import { requireAuth, AuthedRequest } from '../middleware/auth';
import { asyncHandler, AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';

const router = Router();

/** اقتراح طلبية تلقائي بناءً على كل الأصناف اللي تحت حد التنبيه (view: suggested_purchase_order) */
router.get('/suggestions', requireAuth, asyncHandler(async (_req: Request, res: Response) => {
  const result = await pool.query(`SELECT * FROM suggested_purchase_order ORDER BY supplier_name, name`);
  res.json(result.rows);
}));

/** إنشاء طلبية فعلية (يدوي أو من نفس نتيجة الاقتراح بعد ما المستخدم يعدّلها) */
router.post(
  '/',
  requireAuth,
  validateBody([
    { field: 'branchId', required: true, type: 'string' },
    { field: 'supplierId', required: true, type: 'string' },
    { field: 'items', required: true, type: 'array' },
  ]),
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const { branchId, supplierId, items, source } = req.body as {
      branchId: string; supplierId: string; source?: 'manual' | 'auto_suggestion';
      items: { productId: string; qty: number; estimatedUnitCost: number }[];
    };

    if (items.length === 0) throw new AppError('محتاج صنف واحد على الأقل في الطلبية', 400);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const totalEstimated = items.reduce((s, i) => s + i.qty * i.estimatedUnitCost, 0);

      const orderResult = await client.query(
        `INSERT INTO purchase_orders (branch_id, supplier_id, total_estimated, source, created_by)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [branchId, supplierId, totalEstimated, source || 'manual', req.user?.id || null]
      );
      const orderId = orderResult.rows[0].id;

      for (const item of items) {
        await client.query(
          `INSERT INTO purchase_order_items (purchase_order_id, product_id, qty_requested, estimated_unit_cost)
           VALUES ($1,$2,$3,$4)`,
          [orderId, item.productId, item.qty, item.estimatedUnitCost]
        );
      }

      await client.query('COMMIT');
      res.status(201).json({ id: orderId, totalEstimated });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  })
);

/** تعليم طلبية إنها اتبعتت أو استلمت */
router.patch('/:id/status', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.body as { status: 'sent' | 'received' | 'cancelled' };
  if (!['sent', 'received', 'cancelled'].includes(status)) {
    throw new AppError('حالة غير صحيحة', 400);
  }
  const timestampField = status === 'sent' ? 'sent_at' : status === 'received' ? 'received_at' : null;
  const query = timestampField
    ? `UPDATE purchase_orders SET status=$1, ${timestampField}=now() WHERE id=$2 RETURNING *`
    : `UPDATE purchase_orders SET status=$1 WHERE id=$2 RETURNING *`;
  const result = await pool.query(query, [status, req.params.id]);
  if (result.rowCount === 0) throw new AppError('الطلبية غير موجودة', 404);
  res.json(result.rows[0]);
}));

export default router;
