// ============================================================
// Germania-ERP — مسارات استقبال ومزامنة الفواتير
// ============================================================
import { Router, Request, Response } from 'express';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { requireActiveSubscription } from '../middleware/subscription';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

interface IncomingInvoiceItem {
  productId: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

interface IncomingInvoice {
  id: string;
  branchId: string;
  cashierId: string;
  customerId?: string | null;
  items: IncomingInvoiceItem[];
  totalAmount: number;
  discountAmount: number;
  paymentMethod: 'cash' | 'instapay' | 'card' | 'deferred';
  createdOfflineAt: string;
}

interface SyncBody {
  branchId: string;
  deviceId: string;
  invoices: IncomingInvoice[];
}

router.post('/sync', requireAuth, requireActiveSubscription, async (req: Request<{}, {}, SyncBody>, res: Response) => {
  const { branchId, deviceId, invoices } = req.body;

  if (!branchId || !deviceId || !Array.isArray(invoices)) {
    return res.status(400).json({ error: 'بيانات المزامنة ناقصة (branchId, deviceId, invoices مطلوبين)' });
  }

  const results: { id: string; status: 'inserted' | 'duplicate' | 'failed'; error?: string }[] = [];

  for (const invoice of invoices) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const insertInvoice = await client.query(
        `INSERT INTO invoices
           (id, branch_id, cashier_id, customer_id, total_amount, discount_amount, payment_method, created_offline_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          invoice.id, invoice.branchId, invoice.cashierId, invoice.customerId || null,
          invoice.totalAmount, invoice.discountAmount, invoice.paymentMethod, invoice.createdOfflineAt,
        ]
      );

      if (insertInvoice.rowCount === 0) {
        await client.query('ROLLBACK');
        results.push({ id: invoice.id, status: 'duplicate' });
        continue;
      }

      for (const item of invoice.items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id, product_id, qty, unit_price, line_total)
           VALUES ($1,$2,$3,$4,$5)`,
          [invoice.id, item.productId, item.qty, item.unitPrice, item.lineTotal]
        );
      }

      await client.query('COMMIT');
      results.push({ id: invoice.id, status: 'inserted' });
    } catch (err: any) {
      await client.query('ROLLBACK');
      console.error(`فشل حفظ الفاتورة ${invoice.id}:`, err.message);
      results.push({ id: invoice.id, status: 'failed', error: err.message });
    } finally {
      client.release();
    }
  }

  await pool.query(
    `INSERT INTO sync_log (branch_id, device_id, invoices_count) VALUES ($1,$2,$3)`,
    [branchId, deviceId, results.filter(r => r.status === 'inserted').length]
  );

  res.json({ synced: results.filter(r => r.status === 'inserted').length, results });
});

router.post('/used-oil/sync', requireAuth, async (req: Request, res: Response) => {
  const { branchId, records } = req.body as {
    branchId: string;
    records: { id: string; invoiceId?: string | null; litersCollected: number; collectedAt: string }[];
  };

  if (!branchId || !Array.isArray(records)) {
    return res.status(400).json({ error: 'بيانات ناقصة' });
  }

  let inserted = 0;
  for (const r of records) {
    const result = await pool.query(
      `INSERT INTO used_oil_collections (id, branch_id, invoice_id, liters_collected, collected_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (id) DO NOTHING`,
      [r.id, branchId, r.invoiceId || null, r.litersCollected, r.collectedAt]
    );
    if ((result.rowCount ?? 0) > 0) inserted++;
  }

  res.json({ synced: inserted });
});

router.get('/low-stock', requireAuth, asyncHandler(async (_req: Request, res: Response) => {
  const alerts = await pool.query('SELECT * FROM low_stock_alerts');
  res.json(alerts.rows);
}));

export default router;
