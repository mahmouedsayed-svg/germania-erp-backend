// ============================================================
// Germania-ERP — تسجيل الدخول (Auth)
// ============================================================
import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool';
import { asyncHandler, AppError } from '../middleware/errorHandler';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_ME_IN_PRODUCTION';

router.post('/login', asyncHandler(async (req: Request, res: Response) => {
  const { username, password } = req.body as { username: string; password: string };

  if (!username || !password) {
    throw new AppError('اسم المستخدم وكلمة السر مطلوبين', 400);
  }

  const result = await pool.query(
    `SELECT id, full_name, username, password_hash, role, branch_id, is_active
     FROM users WHERE username = $1`,
    [username]
  );

  const user = result.rows[0];
  if (!user || !user.is_active) {
    throw new AppError('اسم المستخدم أو كلمة السر غلط', 401);
  }

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    throw new AppError('اسم المستخدم أو كلمة السر غلط', 401);
  }

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, branchId: user.branch_id },
    JWT_SECRET,
    { expiresIn: '12h' }
  );

  res.json({
    token,
    user: { id: user.id, fullName: user.full_name, username: user.username, role: user.role, branchId: user.branch_id },
  });
}));

export default router;
