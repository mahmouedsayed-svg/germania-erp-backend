import { useState } from 'react';
import LoginPage from './pages/LoginPage';
import CashierPage from './pages/CashierPage';
import { getToken } from './store/authStore';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(!!getToken());

  return loggedIn
    ? <CashierPage onLogout={() => setLoggedIn(false)} />
    : <LoginPage onLoggedIn={() => setLoggedIn(true)} />;
}
