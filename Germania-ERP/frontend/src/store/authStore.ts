// ============================================================
// Germania-ERP — تخزين بيانات جلسة الدخول (Token + المستخدم الحالي)
// ============================================================
export interface CurrentUser {
  id: string;
  fullName: string;
  username: string;
  role: string;
  branchId: string | null;
}

const TOKEN_KEY = 'germania_token';
const USER_KEY = 'germania_user';

export function saveSession(token: string, user: CurrentUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getCurrentUser(): CurrentUser | null {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
