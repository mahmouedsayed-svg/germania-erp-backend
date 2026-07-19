// ============================================================
// Germania-ERP — معالج أخطاء موحّد (Error Handling احترافي)
// أي route لو رمى Exception، هيتلقّط هنا ويترد برسالة منظّمة
// بدل ما السيرفر يقع أو يرجّع HTML خطأ غير مفهوم.
// ============================================================
import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

/** يلف أي async route handler عشان أي خطأ فيه يوصل لـ errorHandler تلقائياً */
export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const message = err instanceof AppError ? err.message : 'حصل خطأ غير متوقع في السيرفر';

  if (statusCode === 500) {
    console.error('خطأ غير متوقع:', err);
  }

  res.status(statusCode).json({ error: message });
}
