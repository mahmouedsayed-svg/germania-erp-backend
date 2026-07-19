// ============================================================
// Germania-ERP — إدارة الاشتراك الشهري (تجربة مجانية + دفع Paymob)
// ============================================================
import { Router, Request, Response } from 'express';
import { pool } from '../db/pool';
import { requireAuth, AuthedRequest } from '../middleware/auth';
import { asyncHandler, AppError } from '../middleware/errorHandler';
import { createSubscriptionPaymentLink, verifyPaymobHmac } from '../services/paymobService';

const router = Router();
const MONTHLY_PRICE_EGP = 300;
const TRIAL_DAYS = 30;

/** GET /api/subscription/status */
router.get('/status', requireAuth, asyncHandler(async (req: AuthedRequest, res: Response) => {
  const branchId = req.user?.branchId;
  const result = await pool.query(
    `SELECT * FROM subscriptions WHERE branch_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [branchId]
  );
  res.json(result.rows[0] || null);
}));

/** POST /api/subscription/start-trial — يبدأ شهر مجاني مرة واحدة لكل فرع */
router.post('/start-trial', requireAuth, asyncHandler(async (req: AuthedRequest, res: Response) => {
  const branchId = req.user?.branchId;
  if (!branchId) throw new AppError('محتاج تكون مربوط بفرع الأول', 400);

  const existing = await pool.query(`SELECT id FROM subscriptions WHERE branch_id = $1`, [branchId]);
  if ((existing.rowCount ?? 0) > 0) {
    throw new AppError('الفرع ده بدأ اشتراك قبل كده بالفعل', 400);
  }

  const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
  const result = await pool.query(
    `INSERT INTO subscriptions (branch_id, plan_name, monthly_price, trial_ends_at, status)
     VALUES ($1,'standard',$2,$3,'trialing') RETURNING *`,
    [branchId, MONTHLY_PRICE_EGP, trialEndsAt]
  );

  res.status(201).json(result.rows[0]);
}));

/** POST /api/subscription/create-payment — ينشئ رابط دفع Paymob لتجديد الاشتراك */
router.post('/create-payment', requireAuth, asyncHandler(async (req: AuthedRequest, res: Response) => {
  const branchId = req.user?.branchId;
  const { firstName, lastName, email, phone } = req.body;

  if (!branchId) throw new AppError('محتاج تكون مربوط بفرع الأول', 400);
  if (!email || !phone) throw new AppError('الإيميل ورقم الهاتف مطلوبين للفوترة', 400);

  const merchantOrderId = `sub-${branchId}-${Date.now()}`;

  // ملحوظة: السطر ده هيرمي خطأ واضح لو مفيش بيانات Paymob حقيقية في .env بعد،
  // وده مقصود بدل ما يفشل بصمت أو يدّي بيانات وهمية.
  const { paymentUrl, orderId } = await createSubscriptionPaymentLink(
    MONTHLY_PRICE_EGP,
    merchantOrderId,
    { first_name: firstName || 'عميل', last_name: lastName || 'الألمانية', email, phone_number: phone }
  );

  const sub = await pool.query(`SELECT id FROM subscriptions WHERE branch_id = $1 ORDER BY created_at DESC LIMIT 1`, [branchId]);

  await pool.query(
    `INSERT INTO payments (subscription_id, branch_id, amount, provider, provider_order_id, status)
     VALUES ($1,$2,$3,'paymob',$4,'pending')`,
    [sub.rows[0]?.id || null, branchId, MONTHLY_PRICE_EGP, String(orderId)]
  );

  res.json({ paymentUrl });
}));

/**
 * POST /api/subscription/webhook — Paymob بيبعت الإشعار ده تلقائياً بعد أي عملية دفع.
 * محتاج تسجل الرابط ده (https://yourdomain.com/api/subscription/webhook) في إعدادات
 * الـ Integration بتاعتك على لوحة تحكم Paymob.
 */
router.post('/webhook', asyncHandler(async (req: Request, res: Response) => {
  const receivedHmac = String(req.query.hmac || '');
  const obj = req.body?.obj || {};

  const isValid = verifyPaymobHmac(obj, receivedHmac);
  if (!isValid) {
    throw new AppError('توقيع الإشعار غير صحيح — الطلب مرفوض', 401);
  }

  const success = obj.success === true || obj.success === 'true';
  const orderId = String(obj.order?.id || obj.order || '');

  const payment = await pool.query(
    `UPDATE payments SET status=$1, raw_response=$2 WHERE provider_order_id=$3 RETURNING *`,
    [success ? 'success' : 'failed', JSON.stringify(obj), orderId]
  );

  if (success && payment.rows[0]) {
    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await pool.query(
      `UPDATE subscriptions SET status='active', current_period_end=$1 WHERE id=$2`,
      [periodEnd, payment.rows[0].subscription_id]
    );
  }

  res.json({ received: true });
}));

export default router;
