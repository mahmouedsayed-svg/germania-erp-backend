// ============================================================
// Germania-ERP — شاشة الكاشير الفعلية (بحث، سلة، دفع، حفظ أوفلاين)
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useSync } from '../hooks/useSync';
import { getCurrentUser, getToken, clearSession } from '../store/authStore';
import {
  saveInvoiceLocally, cacheProducts, searchLocalProducts,
  type LocalInvoiceItem, type LocalProduct,
} from '../db/localDb';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

interface CartLine extends LocalInvoiceItem {}

export default function CashierPage({ onLogout }: { onLogout: () => void }) {
  const user = getCurrentUser();
  const branchId = user?.branchId || '';
  const { isOnline, status, lastSyncCount, syncNow } = useSync(branchId);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocalProduct[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'instapay' | 'card' | 'deferred'>('cash');
  const [discount, setDiscount] = useState(0);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // أول ما الشاشة تفتح وفيه نت: نجيب كل الأصناف ونخزنها محلياً (كتالوج أوفلاين)
  useEffect(() => {
    if (!isOnline) return;
    const token = getToken();
    axios
      .get(`${API_BASE_URL}/api/products`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(({ data }) => cacheProducts(
        data.map((p: any) => ({
          id: p.id, sku: p.sku, name: p.name, brand: p.brand,
          viscosity: p.viscosity, unit: p.unit, salePrice: Number(p.sale_price), stockQty: Number(p.stock_qty),
        }))
      ))
      .catch(() => { /* لو فشل الجلب، البحث هيكمل يشتغل بالكتالوج المحفوظ سابقاً */ });
  }, [isOnline]);

  // بحث: أونلاين من السيرفر (أحدث مخزون)، أوفلاين من الكتالوج المحلي المخزّن
  useEffect(() => {
    const q = query.trim();
    if (!q) { setResults([]); return; }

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
            setResults(data.map((p: any) => ({
              id: p.id, sku: p.sku, name: p.name, brand: p.brand, viscosity: p.viscosity,
              unit: p.unit, salePrice: Number(p.sale_price), stockQty: Number(p.stock_qty), cachedAt: '',
            })));
          }
          return;
        } catch {
          // لو السيرفر رفض أو مفيش نت فعلي رغم isOnline، نكمل بالبحث المحلي تحت
        }
      }
      const local = await searchLocalProducts(q);
      if (!cancelled) setResults(local);
    }
    run();
    return () => { cancelled = true; };
  }, [query, isOnline]);

  function addToCart(p: LocalProduct) {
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

  function updateQty(productId: string, qty: number) {
    if (qty <= 0) {
      setCart(prev => prev.filter(l => l.productId !== productId));
      return;
    }
    setCart(prev => prev.map(l => l.productId === productId ? { ...l, qty, lineTotal: qty * l.unitPrice } : l));
  }

  const total = useMemo(() => cart.reduce((sum, l) => sum + l.lineTotal, 0) - discount, [cart, discount]);

  async function checkout() {
    if (cart.length === 0 || !user) return;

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
    if (isOnline) syncNow();
  }

  return (
    <div style={{ fontFamily: 'sans-serif', direction: 'rtl', padding: 20, maxWidth: 720, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Germania-ERP — كاشير {user?.fullName ? `(${user.fullName})` : ''}</h2>
        <button onClick={() => { clearSession(); onLogout(); }}>خروج</button>
      </div>

      <div style={{
        padding: '8px 12px', borderRadius: 8, marginBottom: 16,
        background: isOnline ? '#e6f7ee' : '#fdecea', color: isOnline ? '#146c43' : '#b02a37',
      }}>
        {isOnline ? '🟢 متصل بالإنترنت' : '🔴 غير متصل — العمل أوفلاين، هيتزامن تلقائياً بمجرد رجوع النت'}
        {' — '}حالة المزامنة: {status}
        {lastSyncCount > 0 && ` (آخر مزامنة: ${lastSyncCount} فاتورة)`}
      </div>

      <input
        placeholder="ابحث عن صنف بالاسم أو الماركة..."
        value={query}
        onChange={e => setQuery(e.target.value)}
        style={{ width: '100%', padding: 10, fontSize: 16, marginBottom: 8 }}
      />

      {results.length > 0 && (
        <div style={{ border: '1px solid #ddd', borderRadius: 8, marginBottom: 16 }}>
          {results.map(p => (
            <div key={p.id} onClick={() => addToCart(p)}
              style={{ padding: 10, borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', justifyContent: 'space-between' }}>
              <span>{p.name} {p.brand ? `— ${p.brand}` : ''} {p.viscosity ? `(${p.viscosity})` : ''}</span>
              <span>{p.salePrice.toFixed(2)} ج.م</span>
            </div>
          ))}
        </div>
      )}

      <h3>السلة</h3>
      {cart.length === 0 && <p style={{ color: '#777' }}>السلة فاضية — ابحث وضيف أصناف.</p>}
      {cart.map(line => (
        <div key={line.productId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee' }}>
          <span>{line.productName}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button onClick={() => updateQty(line.productId, line.qty - 1)}>-</button>
            <span>{line.qty}</span>
            <button onClick={() => updateQty(line.productId, line.qty + 1)}>+</button>
            <span style={{ minWidth: 80, textAlign: 'left' }}>{line.lineTotal.toFixed(2)} ج.م</span>
          </div>
        </div>
      ))}

      {cart.length > 0 && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <label>خصم (ج.م)</label>
            <input type="number" min={0} value={discount}
              onChange={e => setDiscount(Number(e.target.value) || 0)}
              style={{ width: 100, padding: 6 }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
            <label>طريقة الدفع</label>
            <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as any)}>
              <option value="cash">كاش</option>
              <option value="instapay">إنستاباي</option>
              <option value="card">فيزا</option>
              <option value="deferred">آجل</option>
            </select>
          </div>

          <h3 style={{ textAlign: 'left', marginTop: 16 }}>الإجمالي: {total.toFixed(2)} ج.م</h3>

          <button onClick={checkout} style={{ width: '100%', padding: 14, fontSize: 18, marginTop: 8 }}>
            إتمام البيع وحفظ الفاتورة
          </button>
        </>
      )}

      {savedMsg && (
        <p style={{ background: '#e6f7ee', color: '#146c43', padding: 10, borderRadius: 8, marginTop: 12 }}>
          ✅ {savedMsg}
        </p>
      )}
    </div>
  );
}
