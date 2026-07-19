// ============================================================
// Germania-ERP — التحقق من حالة الاشتراك قبل السماح بالاستخدام
// (شهر تجريبي مجاني، وبعده لازم اشتراك فعّال 300 ج.م/شهر)
// ============================================================
import { Response, NextFunction } from 'express';
import { pool } from '../db/pool';
import { AuthedRequest } from './auth';
import { AppError, asyncHandler } from './errorHandler';

export const requireActiveSubscription = asyncHandler(
  async (req: AuthedRequest, _res: Response, next: NextFunction) => {
    const branchId = req.user?.branchId;
    if (!branchId) return next(); // admin عام من غير فرع محدد (نادراً) - يعدي

    const result = await pool.query(
      `SELECT status, trial_ends_at, current_period_end FROM subscriptions WHERE branch_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [branchId]
    );

    const sub = result.rows[0];
    if (!sub) {
      throw new AppError('الفرع ده لسه معملوش اشتراك. ابدأ الشهر المجاني من شاشة الاشتراك.', 402);
    }

    const now = new Date();
    const trialActive = sub.status === 'trialing' && sub.trial_ends_at && new Date(sub.trial_ends_at) > now;
    const subscriptionActive = sub.status === 'active' && sub.current_period_end && new Date(sub.current_period_end) > now;

    if (!trialActive && !subscriptionActive) {
      throw new AppError('انتهى الاشتراك أو الفترة التجريبية. جدد الاشتراك عشان تكمل استخدام النظام.', 402);
    }

    next();
  }
);
