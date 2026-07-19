import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
// ============================================================
// Germania-ERP — شاشة الكاشير الفعلية (بحث، سلة، دفع، حفظ أوفلاين)
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useSync } from '../hooks/useSync';
import { getCurrentUser, getToken, clearSession } from '../store/authStore';
import { saveInvoiceLocally, cacheProducts, searchLocalProducts, } from '../db/localDb';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
export default function CashierPage({ onLogout }) {
    const user = getCurrentUser();
    const branchId = user?.branchId || '';
    const { isOnline, status, lastSyncCount, syncNow } = useSync(branchId);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [cart, setCart] = useState([]);
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [discount, setDiscount] = useState(0);
    const [savedMsg, setSavedMsg] = useState(null);
    // أول ما الشاشة تفتح وفيه نت: نجيب كل الأصناف ونخزنها محلياً (كتالوج أوفلاين)
    useEffect(() => {
        if (!isOnline)
            return;
        const token = getToken();
        axios
            .get(`${API_BASE_URL}/api/products`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
            .then(({ data }) => cacheProducts(data.map((p) => ({
            id: p.id, sku: p.sku, name: p.name, brand: p.brand,
            viscosity: p.viscosity, unit: p.unit, salePrice: Number(p.sale_price), stockQty: Number(p.stock_qty),
        }))))
            .catch(() => { });
    }, [isOnline]);
    // بحث: أونلاين من السيرفر (أحدث مخزون)، أوفلاين من الكتالوج المحلي المخزّن
    useEffect(() => {
        const q = query.trim();
        if (!q) {
            setResults([]);
            return;
        }
        let cancelled = false;
        async function run() {
            if (isOnline) {
                try {
                    const token = getToken();
                    const { data } = await axios.get(`${API_BASE_URL}/api/products/search`, {
                        params: { q },
                        headers: token ? { Authorization: `Bearer ${token}` } : {},
                    });
                    if (!cancelled) {
                        setResults(data.map((p) => ({
                            id: p.id, sku: p.sku, name: p.name, brand: p.brand, viscosity: p.viscosity,
                            unit: p.unit, salePrice: Number(p.sale_price), stockQty: Number(p.stock_qty), cachedAt: '',
                        })));
                    }
                    return;
                }
                catch {
                    // لو السيرفر رفض أو مفيش نت فعلي رغم isOnline، نكمل بالبحث المحلي تحت
                }
            }
            const local = await searchLocalProducts(q);
            if (!cancelled)
                setResults(local);
        }
        run();
        return () => { cancelled = true; };
    }, [query, isOnline]);
    function addToCart(p) {
        setCart(prev => {
            const existing = prev.find(l => l.productId === p.id);
            if (existing) {
                return prev.map(l => l.productId === p.id
                    ? { ...l, qty: l.qty + 1, lineTotal: (l.qty + 1) * l.unitPrice }
                    : l);
            }
            return [...prev, { productId: p.id, productName: p.name, qty: 1, unitPrice: p.salePrice, lineTotal: p.salePrice }];
        });
        setQuery('');
        setResults([]);
    }
    function updateQty(productId, qty) {
        if (qty <= 0) {
            setCart(prev => prev.filter(l => l.productId !== productId));
            return;
        }
        setCart(prev => prev.map(l => l.productId === productId ? { ...l, qty, lineTotal: qty * l.unitPrice } : l));
    }
    const total = useMemo(() => cart.reduce((sum, l) => sum + l.lineTotal, 0) - discount, [cart, discount]);
    async function checkout() {
        if (cart.length === 0 || !user)
            return;
        await saveInvoiceLocally({
            id: crypto.randomUUID(),
            branchId: user.branchId || '',
            cashierId: user.id,
            items: cart,
            totalAmount: total,
            discountAmount: discount,
            paymentMethod,
            createdOfflineAt: new Date().toISOString(),
        });
        setCart([]);
        setDiscount(0);
        setSavedMsg(isOnline ? 'اتحفظت الفاتورة وجاري مزامنتها فوراً...' : 'اتحفظت الفاتورة محلياً — هتتزامن تلقائياً بمجرد رجوع النت.');
        setTimeout(() => setSavedMsg(null), 4000);
        if (isOnline)
            syncNow();
    }
    return (_jsxs("div", { style: { fontFamily: 'sans-serif', direction: 'rtl', padding: 20, maxWidth: 720, margin: '0 auto' }, children: [_jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }, children: [_jsxs("h2", { children: ["Germania-ERP \u2014 \u0643\u0627\u0634\u064A\u0631 ", user?.fullName ? `(${user.fullName})` : ''] }), _jsx("button", { onClick: () => { clearSession(); onLogout(); }, children: "\u062E\u0631\u0648\u062C" })] }), _jsxs("div", { style: {
                    padding: '8px 12px', borderRadius: 8, marginBottom: 16,
                    background: isOnline ? '#e6f7ee' : '#fdecea', color: isOnline ? '#146c43' : '#b02a37',
                }, children: [isOnline ? '🟢 متصل بالإنترنت' : '🔴 غير متصل — العمل أوفلاين، هيتزامن تلقائياً بمجرد رجوع النت', ' — ', "\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629: ", status, lastSyncCount > 0 && ` (آخر مزامنة: ${lastSyncCount} فاتورة)`] }), _jsx("input", { placeholder: "\u0627\u0628\u062D\u062B \u0639\u0646 \u0635\u0646\u0641 \u0628\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0645\u0627\u0631\u0643\u0629...", value: query, onChange: e => setQuery(e.target.value), style: { width: '100%', padding: 10, fontSize: 16, marginBottom: 8 } }), results.length > 0 && (_jsx("div", { style: { border: '1px solid #ddd', borderRadius: 8, marginBottom: 16 }, children: results.map(p => (_jsxs("div", { onClick: () => addToCart(p), style: { padding: 10, borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', justifyContent: 'space-between' }, children: [_jsxs("span", { children: [p.name, " ", p.brand ? `— ${p.brand}` : '', " ", p.viscosity ? `(${p.viscosity})` : ''] }), _jsxs("span", { children: [p.salePrice.toFixed(2), " \u062C.\u0645"] })] }, p.id))) })), _jsx("h3", { children: "\u0627\u0644\u0633\u0644\u0629" }), cart.length === 0 && _jsx("p", { style: { color: '#777' }, children: "\u0627\u0644\u0633\u0644\u0629 \u0641\u0627\u0636\u064A\u0629 \u2014 \u0627\u0628\u062D\u062B \u0648\u0636\u064A\u0641 \u0623\u0635\u0646\u0627\u0641." }), cart.map(line => (_jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee' }, children: [_jsx("span", { children: line.productName }), _jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("button", { onClick: () => updateQty(line.productId, line.qty - 1), children: "-" }), _jsx("span", { children: line.qty }), _jsx("button", { onClick: () => updateQty(line.productId, line.qty + 1), children: "+" }), _jsxs("span", { style: { minWidth: 80, textAlign: 'left' }, children: [line.lineTotal.toFixed(2), " \u062C.\u0645"] })] })] }, line.productId))), cart.length > 0 && (_jsxs(_Fragment, { children: [_jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', marginTop: 16 }, children: [_jsx("label", { children: "\u062E\u0635\u0645 (\u062C.\u0645)" }), _jsx("input", { type: "number", min: 0, value: discount, onChange: e => setDiscount(Number(e.target.value) || 0), style: { width: 100, padding: 6 } })] }), _jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', marginTop: 8 }, children: [_jsx("label", { children: "\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639" }), _jsxs("select", { value: paymentMethod, onChange: e => setPaymentMethod(e.target.value), children: [_jsx("option", { value: "cash", children: "\u0643\u0627\u0634" }), _jsx("option", { value: "instapay", children: "\u0625\u0646\u0633\u062A\u0627\u0628\u0627\u064A" }), _jsx("option", { value: "card", children: "\u0641\u064A\u0632\u0627" }), _jsx("option", { value: "deferred", children: "\u0622\u062C\u0644" })] })] }), _jsxs("h3", { style: { textAlign: 'left', marginTop: 16 }, children: ["\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A: ", total.toFixed(2), " \u062C.\u0645"] }), _jsx("button", { onClick: checkout, style: { width: '100%', padding: 14, fontSize: 18, marginTop: 8 }, children: "\u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0628\u064A\u0639 \u0648\u062D\u0641\u0638 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629" })] })), savedMsg && (_jsxs("p", { style: { background: '#e6f7ee', color: '#146c43', padding: 10, borderRadius: 8, marginTop: 12 }, children: ["\u2705 ", savedMsg] }))] }));
}
