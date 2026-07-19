// ============================================================
// Germania-ERP — Middleware التحقق من تسجيل الدخول (JWT)
// ============================================================
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_ME_IN_PRODUCTION';

export interface AuthedRequest extends Request {
  user?: { id: string; username: string; role: string; branchId: string | null };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'محتاج تسجل دخول الأول (توكن مفقود)' });
  }
  const token = header.slice('Bearer '.length);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthedRequest['user'];
    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'جلسة الدخول منتهية أو غير صحيحة' });
  }
}

/** يقصر صلاحية استخدام مسار معيّن على أدوار محددة (مثلاً admin بس) */
export function requireRole(...roles: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'مفيش صلاحية كافية لتنفيذ العملية دي' });
    }
    next();
  };
}
