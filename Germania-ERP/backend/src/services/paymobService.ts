// ============================================================
// Germania-ERP — تكامل بوابة الدفع Paymob (الأكثر استخداماً في مصر)
// ============================================================
// مهم جداً: عشان الكود ده يشتغل فعلياً محتاج تعمل حساب تاجر على Paymob
// (paymob.com) — بيتطلب مستندات تجارية حقيقية (سجل تجاري/بطاقة ضريبية).
// بعد الموافقة هتاخد: API Key + Integration ID + Iframe ID + HMAC Secret
// وتحطهم في ملف .env بدل القيم الفاضية.
// ============================================================
import axios from 'axios';
import crypto from 'crypto';
import { AppError } from '../middleware/errorHandler';

const PAYMOB_BASE = 'https://accept.paymob.com/api';

interface PaymobConfig {
  apiKey: string;
  integrationId: string;
  iframeId: string;
  hmacSecret: string;
}

function getConfig(): PaymobConfig {
  const apiKey = process.env.PAYMOB_API_KEY || '';
  const integrationId = process.env.PAYMOB_INTEGRATION_ID || '';
  const iframeId = process.env.PAYMOB_IFRAME_ID || '';
  const hmacSecret = process.env.PAYMOB_HMAC_SECRET || '';

  if (!apiKey || !integrationId || !iframeId || !hmacSecret) {
    throw new AppError(
      'بيانات Paymob مش متظبطة في .env — لازم PAYMOB_API_KEY, PAYMOB_INTEGRATION_ID, PAYMOB_IFRAME_ID, PAYMOB_HMAC_SECRET',
      400
    );
  }
  return { apiKey, integrationId, iframeId, hmacSecret };
}

/** خطوة 1: الحصول على Auth Token من Paymob */
async function getAuthToken(apiKey: string): Promise<string> {
  const { data } = await axios.post(`${PAYMOB_BASE}/auth/tokens`, { api_key: apiKey });
  return data.token;
}

/** خطوة 2: إنشاء طلب دفع (Order) */
async function createOrder(authToken: string, amountCents: number, merchantOrderId: string) {
  const { data } = await axios.post(`${PAYMOB_BASE}/ecommerce/orders`, {
    auth_token: authToken,
    delivery_needed: false,
    amount_cents: amountCents,
    currency: 'EGP',
    merchant_order_id: merchantOrderId,
    items: [],
  });
  return data;
}

/** خطوة 3: طلب مفتاح الدفع (Payment Key) اللي بيتحط في رابط الـ iframe */
async function getPaymentKey(
  authToken: string, orderId: number, amountCents: number,
  billingData: { first_name: string; last_name: string; email: string; phone_number: string }
) {
  const { data } = await axios.post(`${PAYMOB_BASE}/acceptance/payment_keys`, {
    auth_token: authToken,
    amount_cents: amountCents,
    expiration: 3600,
    order_id: orderId,
    billing_data: {
      first_name: billingData.first_name,
      last_name: billingData.last_name,
      email: billingData.email,
      phone_number: billingData.phone_number,
      apartment: 'NA', floor: 'NA', street: 'NA', building: 'NA',
      city: 'Cairo', country: 'EG', state: 'NA', postal_code: 'NA',
    },
    currency: 'EGP',
    integration_id: Number(process.env.PAYMOB_INTEGRATION_ID),
  });
  return data.token as string;
}

/**
 * ينشئ رابط دفع كامل جاهز يتبعت للعميل (واتساب/إيميل) يدفع بيه بالفيزا أو المحفظة.
 * الاستخدام: await createSubscriptionPaymentLink(300, 'branch-123', {...billingData})
 */
export async function createSubscriptionPaymentLink(
  amountEGP: number,
  merchantOrderId: string,
  billingData: { first_name: string; last_name: string; email: string; phone_number: string }
) {
  const config = getConfig();
  const amountCents = Math.round(amountEGP * 100);

  const authToken = await getAuthToken(config.apiKey);
  const order = await createOrder(authToken, amountCents, merchantOrderId);
  const paymentKey = await getPaymentKey(authToken, order.id, amountCents, billingData);

  return {
    paymentUrl: `https://accept.paymob.com/api/acceptance/iframes/${config.iframeId}?payment_token=${paymentKey}`,
    orderId: order.id,
  };
}

/**
 * يتحقق من صحة إشعار الدفع (Webhook) اللي بيبعته Paymob بعد نجاح/فشل أي عملية،
 * عشان نتأكد إن الإشعار جاي فعلاً من Paymob مش من حد بيحاول يزوّر نجاح الدفع.
 */
export function verifyPaymobHmac(query: Record<string, string>, receivedHmac: string): boolean {
  const config = getConfig();
  // ترتيب الحقول ده محدد من مستندات Paymob نفسها ولازم يتاخد بالظبط زي ما هو
  const orderedKeys = [
    'amount_cents','created_at','currency','error_occured','has_parent_transaction','id',
    'integration_id','is_3d_secure','is_auth','is_capture','is_refunded','is_standalone_payment',
    'is_voided','order','owner','pending','source_data_pan','source_data_sub_type','source_data_type','success',
  ];
  const concatenated = orderedKeys.map(k => query[k] ?? '').join('');
  const computed = crypto.createHmac('sha512', config.hmacSecret).update(concatenated).digest('hex');
  return computed === receivedHmac;
}
