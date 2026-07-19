import { jsx as _jsx } from "react/jsx-runtime";
import { useState } from 'react';
import LoginPage from './pages/LoginPage';
import CashierPage from './pages/CashierPage';
import { getToken } from './store/authStore';
export default function App() {
    const [loggedIn, setLoggedIn] = useState(!!getToken());
    return loggedIn
        ? _jsx(CashierPage, { onLogout: () => setLoggedIn(false) })
        : _jsx(LoginPage, { onLoggedIn: () => setLoggedIn(true) });
}
