import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import axios from 'axios';
import { saveSession } from '../store/authStore';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
export default function LoginPage({ onLoggedIn }) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);
    async function handleSubmit(e) {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            const { data } = await axios.post(`${API_BASE_URL}/api/auth/login`, { username, password });
            saveSession(data.token, data.user);
            onLoggedIn();
        }
        catch (err) {
            setError(err?.response?.data?.error || 'حصل خطأ في تسجيل الدخول. تأكد إنك متصل بالسيرفر.');
        }
        finally {
            setLoading(false);
        }
    }
    return (_jsxs("div", { style: { maxWidth: 360, margin: '80px auto', fontFamily: 'sans-serif', direction: 'rtl' }, children: [_jsx("h2", { children: "\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u2014 Germania-ERP" }), _jsxs("form", { onSubmit: handleSubmit, children: [_jsxs("div", { style: { marginBottom: 12 }, children: [_jsx("label", { children: "\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645" }), _jsx("br", {}), _jsx("input", { value: username, onChange: e => setUsername(e.target.value), style: { width: '100%', padding: 8 } })] }), _jsxs("div", { style: { marginBottom: 12 }, children: [_jsx("label", { children: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631" }), _jsx("br", {}), _jsx("input", { type: "password", value: password, onChange: e => setPassword(e.target.value), style: { width: '100%', padding: 8 } })] }), error && _jsx("p", { style: { color: 'crimson' }, children: error }), _jsx("button", { type: "submit", disabled: loading, style: { width: '100%', padding: 10 }, children: loading ? 'جاري الدخول...' : 'دخول' })] }), _jsxs("p", { style: { color: '#777', fontSize: 13, marginTop: 16 }, children: ["\u0644\u0633\u0647 \u0645\u0639\u0645\u0644\u062A\u0634 \u0645\u0633\u062A\u062E\u062F\u0645\u061F \u0634\u063A\u0651\u0644 \u0645\u0646 \u0627\u0644\u0640 backend:", _jsx("br", {}), _jsx("code", { children: "npm run create-admin -- admin \"\u0643\u0644\u0645\u0629_\u0633\u0631\" \"\u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0643\u0627\u0645\u0644\"" })] })] }));
}
