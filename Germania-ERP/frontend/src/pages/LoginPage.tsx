import { useState } from 'react';
import axios from 'axios';
import { saveSession } from '../store/authStore';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

export default function LoginPage({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/auth/login`, { username, password });
      saveSession(data.token, data.user);
      onLoggedIn();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'حصل خطأ في تسجيل الدخول. تأكد إنك متصل بالسيرفر.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 360, margin: '80px auto', fontFamily: 'sans-serif', direction: 'rtl' }}>
      <h2>تسجيل الدخول — Germania-ERP</h2>
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 12 }}>
          <label>اسم المستخدم</label><br />
          <input value={username} onChange={e => setUsername(e.target.value)} style={{ width: '100%', padding: 8 }} />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label>كلمة السر</label><br />
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} style={{ width: '100%', padding: 8 }} />
        </div>
        {error && <p style={{ color: 'crimson' }}>{error}</p>}
        <button type="submit" disabled={loading} style={{ width: '100%', padding: 10 }}>
          {loading ? 'جاري الدخول...' : 'دخول'}
        </button>
      </form>
      <p style={{ color: '#777', fontSize: 13, marginTop: 16 }}>
        لسه معملتش مستخدم؟ شغّل من الـ backend:<br />
        <code>npm run create-admin -- admin "كلمة_سر" "الاسم الكامل"</code>
      </p>
    </div>
  );
}
