// ============================================================
// Germania-ERP — قاعدة البيانات المحلية (Dexie / IndexedDB)
// بتحفظ الفواتير والكتالوج محلياً عشان الكاشير يشتغل حتى بدون نت.
// ============================================================
import Dexie, { type Table } from 'dexie';

export interface LocalInvoiceItem {
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface LocalInvoice {
  id: string;
  branchId: string;
  cashierId: string;
  customerId?: string | null;
  items: LocalInvoiceItem[];
  totalAmount: number;
  discountAmount: number;
  paymentMethod: 'cash' | 'instapay' | 'card' | 'deferred';
  createdOfflineAt: string;
  synced: 0 | 1;   // Dexie بيفضّل أرقام في الفهرسة بدل boolean
  syncedAt?: string | null;
}

export interface LocalProduct {
  id: string;
  sku: string;
  name: string;
  brand: string;
  viscosity?: string | null;
  unit: string;
  salePrice: number;
  stockQty: number;
  cachedAt: string;
}

class GermaniaLocalDb extends Dexie {
  invoices!: Table<LocalInvoice, string>;
  products!: Table<LocalProduct, string>;

  constructor() {
    super('germania_erp_local');
    this.version(1).stores({
      invoices: 'id, synced, createdOfflineAt, branchId',
      products: 'id, sku, name, brand',
    });
  }
}

export const localDb = new GermaniaLocalDb();

export async function saveInvoiceLocally(invoice: Omit<LocalInvoice, 'synced'>): Promise<void> {
  await localDb.invoices.put({ ...invoice, synced: 0 });
}

export async function getUnsyncedInvoices(): Promise<LocalInvoice[]> {
  return localDb.invoices.where('synced').equals(0).toArray();
}

export async function markInvoiceSynced(id: string): Promise<void> {
  await localDb.invoices.update(id, { synced: 1, syncedAt: new Date().toISOString() });
}

/** تحديث الكتالوج المحلي (يُستخدم لما يبقى فيه نت، عشان البحث يفضل شغال أوفلاين بعد كده) */
export async function cacheProducts(products: Omit<LocalProduct, 'cachedAt'>[]): Promise<void> {
  const now = new Date().toISOString();
  await localDb.products.bulkPut(products.map(p => ({ ...p, cachedAt: now })));
}

export async function searchLocalProducts(query: string): Promise<LocalProduct[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const all = await localDb.products.toArray();
  return all.filter(p =>
    p.name.toLowerCase().includes(q) ||
    p.brand?.toLowerCase().includes(q) ||
    p.sku.toLowerCase().includes(q)
  ).slice(0, 30);
}
