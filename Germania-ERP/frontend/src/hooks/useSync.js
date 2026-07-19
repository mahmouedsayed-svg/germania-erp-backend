// ============================================================
// Germania-ERP — محرك المزامنة التلقائي
// ============================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { getUnsyncedInvoices, markInvoiceSynced } from '../db/localDb';
import { getToken } from '../store/authStore';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const DEVICE_ID_KEY = 'germania_device_id';
function getDeviceId() {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
}
export function useSync(branchId) {
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [status, setStatus] = useState(navigator.onLine ? 'idle' : 'offline');
    const [lastSyncCount, setLastSyncCount] = useState(0);
    const syncingRef = useRef(false);
    const runSync = useCallback(async () => {
        if (syncingRef.current)
            return;
        if (!navigator.onLine) {
            setStatus('offline');
            return;
        }
        const pending = await getUnsyncedInvoices();
        if (pending.length === 0) {
            setStatus('idle');
            return;
        }
        syncingRef.current = true;
        setStatus('syncing');
        try {
            const token = getToken();
            const { data } = await axios.post(`${API_BASE_URL}/api/invoices/sync`, { branchId, deviceId: getDeviceId(), invoices: pending }, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
            // مهم: بنعلّم كـ "متزامنة" بس الفواتير اللي السيرفر فعلاً أكّد حفظها
            // (inserted أو duplicate = موجودة عنده بالفعل). أي فاتورة status: 'failed'
            // بتفضل غير متزامنة محلياً عشان تتحاول تاني في المرة الجاية، بدل ما تتفقد بصمت.
            let confirmedCount = 0;
            const failed = [];
            for (const result of data.results) {
                if (result.status === 'inserted' || result.status === 'duplicate') {
                    await markInvoiceSynced(result.id);
                    confirmedCount++;
                }
                else {
                    failed.push({ id: result.id, error: result.error });
                }
            }
            if (failed.length > 0) {
                console.error('Germania-ERP: فواتير فشلت في المزامنة وهتتحاول تاني لاحقاً:', failed);
                setStatus('error');
            }
            else {
                setStatus('success');
            }
            setLastSyncCount(confirmedCount);
        }
        catch (err) {
            console.error('Germania-ERP sync failed:', err);
            setStatus('error');
        }
        finally {
            syncingRef.current = false;
        }
    }, [branchId]);
    useEffect(() => {
        function handleOnline() { setIsOnline(true); runSync(); }
        function handleOffline() { setIsOnline(false); setStatus('offline'); }
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        const interval = setInterval(() => { if (navigator.onLine)
            runSync(); }, 60000);
        if (navigator.onLine)
            runSync();
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            clearInterval(interval);
        };
    }, [runSync]);
    return { isOnline, status, lastSyncCount, syncNow: runSync };
}
