// ============================================================
// Germania-ERP — قاعدة البيانات المحلية (Dexie / IndexedDB)
// بتحفظ الفواتير والكتالوج محلياً عشان الكاشير يشتغل حتى بدون نت.
// ============================================================
import Dexie from 'dexie';
class GermaniaLocalDb extends Dexie {
    constructor() {
        super('germania_erp_local');
        Object.defineProperty(this, "invoices", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "products", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this.version(1).stores({
            invoices: 'id, synced, createdOfflineAt, branchId',
            products: 'id, sku, name, brand',
        });
    }
}
export const localDb = new GermaniaLocalDb();
export async function saveInvoiceLocally(invoice) {
    await localDb.invoices.put({ ...invoice, synced: 0 });
}
export async function getUnsyncedInvoices() {
    return localDb.invoices.where('synced').equals(0).toArray();
}
export async function markInvoiceSynced(id) {
    await localDb.invoices.update(id, { synced: 1, syncedAt: new Date().toISOString() });
}
/** تحديث الكتالوج المحلي (يُستخدم لما يبقى فيه نت، عشان البحث يفضل شغال أوفلاين بعد كده) */
export async function cacheProducts(products) {
    const now = new Date().toISOString();
    await localDb.products.bulkPut(products.map(p => ({ ...p, cachedAt: now })));
}
export async function searchLocalProducts(query) {
    const q = query.trim().toLowerCase();
    if (!q)
        return [];
    const all = await localDb.products.toArray();
    return all.filter(p => p.name.toLowerCase().includes(q) ||
        p.brand?.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)).slice(0, 30);
}
