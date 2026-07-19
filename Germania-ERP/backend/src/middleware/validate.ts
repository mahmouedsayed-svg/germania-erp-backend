// ============================================================
// Germania-ERP — تحقق بسيط من المدخلات (بدون مكتبة خارجية إضافية)
// ============================================================
import { Request, Response, NextFunction } from 'express';
import { AppError } from './errorHandler';

type Rule = { field: string; required?: boolean; type?: 'string' | 'number' | 'array' };

export function validateBody(rules: Rule[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    for (const rule of rules) {
      const value = req.body?.[rule.field];
      if (rule.required && (value === undefined || value === null || value === '')) {
        return next(new AppError(`الحقل "${rule.field}" مطلوب`, 400));
      }
      if (value !== undefined && rule.type) {
        if (rule.type === 'array' && !Array.isArray(value)) {
          return next(new AppError(`الحقل "${rule.field}" لازم يكون مصفوفة`, 400));
        }
        if (rule.type !== 'array' && typeof value !== rule.type) {
          return next(new AppError(`الحقل "${rule.field}" لازم يكون من نوع ${rule.type}`, 400));
        }
      }
    }
    next();
  };
}
