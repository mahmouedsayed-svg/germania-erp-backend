// ============================================================
// Germania-ERP — سكريبت إنشاء مستخدم أدمن بكلمة سر حقيقية (bcrypt)
// الاستخدام:
//   npm run create-admin -- <username> <password> "<الاسم الكامل>" [branchId]
// مثال:
//   npm run create-admin -- admin "P@ssw0rd123" "المدير العام" 11111111-1111-1111-1111-111111111111
// ============================================================
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool';

async function main() {
  const [, , username, password, fullName, branchId] = process.argv;

  if (!username || !password || !fullName) {
    console.error('الاستخدام: npm run create-admin -- <username> <password> "<الاسم الكامل>" [branchId]');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await pool.query(
    `INSERT INTO users (branch_id, full_name, username, password_hash, role)
     VALUES ($1,$2,$3,$4,'admin')
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [branchId || null, fullName, username, passwordHash]
  );

  console.log(`✅ اتعمل مستخدم أدمن باسم "${username}" بنجاح.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('حصل خطأ:', err);
  process.exit(1);
});
