# دليل الاختبار الكامل — قبل الرفع النهائي للسيرفر

فيه مسارين هنا. اعمل الاتنين بالترتيب: أولاً على جهازك (أسرع للتعديل والتجربة)، وبعدين أونلاين (نفس تجربة العميل الحقيقي من أي مكان).

---

## 🖥️ المسار الأول: على جهاز الكمبيوتر بتاعك

### 1) ثبّت البرامج المطلوبة (مرة واحدة بس)
- **Node.js** (نسخة 20 أو أحدث): نزّله من nodejs.org — اختار زرار "LTS"
- **PostgreSQL**: نزّله من postgresql.org/download — وقت التثبيت هيطلب منك تحط كلمة سر لليوزر `postgres`، احفظها هتحتاجها

### 2) جهّز قاعدة البيانات
افتح "SQL Shell (psql)" (بيتثبت مع PostgreSQL) أو أي Terminal، واكتب:
```bash
createdb germania_erp
psql germania_erp -f database/schema.sql
psql germania_erp -f database/seed.sql
```
(لو اتطلب منك يوزر وباسورد، استخدم `postgres` وكلمة السر اللي حطيتها وقت التثبيت)

### 3) شغّل الـ Backend
```bash
cd backend
copy .env.example .env        # على ويندوز — أو cp .env.example .env على ماك/لينكس
```
افتح ملف `.env` بأي محرر نصوص وعدّل `DATABASE_URL` ليبقى شكله كده:
```
DATABASE_URL=postgres://postgres:كلمة_السر_بتاعتك@localhost:5432/germania_erp
```
بعدين:
```bash
npm install
npm run create-admin -- admin "P@ssw0rd123" "المدير العام" 11111111-1111-1111-1111-111111111111
npm run dev
```
لو شفت رسالة "Germania-ERP backend شغال على http://localhost:4000" يبقى تمام.

### 4) شغّل الـ Frontend (افتح Terminal تاني، سيب الأول شغال)
```bash
cd frontend
copy .env.example .env
npm install
npm run dev
```
افتح المتصفح على `http://localhost:5173` — سجّل دخول بـ `admin` / `P@ssw0rd123` وجرّب كل حاجة: بيع، بحث عن صنف، تنبيهات المخزون، العملاء، طلبات التوريد، التقارير.

---

## 🌐 المسار الثاني: نسخة تجريبية أونلاين (Railway) — رابط حقيقي من أي مكان

### 1) اعمل حساب على railway.app (بالإيميل، فيه رصيد مجاني تجريبي)

### 2) ثبّت أداة Railway CLI وسجّل دخول
```bash
npm install -g @railway/cli
railway login
```

### 3) جهّز قاعدة البيانات
من لوحة تحكم Railway: **New Project → Provision PostgreSQL**
بعد ما تتظبط، هتلاقي في تبويب **Variables** قيمة `DATABASE_URL` — انسخها.

### 4) ارفع الـ Backend
```bash
cd backend
railway init                 # اختار نفس المشروع اللي عملته فوق
railway variables set DATABASE_URL="القيمة اللي نسختها"
railway variables set JWT_SECRET="حاجة سرية طويلة وعشوائية"
railway up
```
Railway هيديك رابط عام (زي `germania-backend-production.up.railway.app`) — ده رابط الـ API الحقيقي بتاعك.

### 5) شغّل ملفات قاعدة البيانات على النسخة الأونلاين
```bash
railway connect postgres
```
ده هيفتحلك psql متصل بقاعدة البيانات الأونلاين مباشرة — نفّذ فيه:
```sql
\i database/schema.sql
\i database/seed.sql
```

### 6) اعمل مستخدم أدمن على النسخة الأونلاين
```bash
railway run npm run create-admin -- admin "P@ssw0rd123" "المدير العام" 11111111-1111-1111-1111-111111111111
```

### 7) ارفع الـ Frontend على Netlify (بالظبط زي ما عملنا مع موقع الديزل)
في `frontend/.env` غيّر:
```
VITE_API_BASE_URL=https://الرابط-اللي-إديهولك-Railway
```
```bash
cd frontend
npm run build
```
اسحب مجلد `dist` الناتج على **app.netlify.com/drop** زي بالظبط ما عملنا قبل كده.

**كده هيبقى عندك رابط حقيقي (مثلاً `random-name.netlify.app`) تقدر تفتحه من أي موبايل أو كمبيوتر وتجرب النظام فعلياً بقاعدة بيانات أونلاين حقيقية — ده أقرب حاجة لتجربة العميل الفعلي قبل الإطلاق النهائي.**

---

## ✅ قائمة اختبار سريعة قبل ما تعتبره جاهز
- [ ] تسجيل الدخول شغال
- [ ] البحث عن صنف بيرجع نتائج صح
- [ ] البيع بيخصم من المخزون فعلاً (جرّب صنف كميته قليلة وشوف الرقم بينزل)
- [ ] قفل النت من على جهازك وجرّب تعمل فاتورة (لازم تتحفظ محلياً) وبعدين رجّع النت وشوف إنها اتزامنت
- [ ] شاشة المخزون بتوريك تنبيه أحمر للصنف اللي وصل للحد
- [ ] إضافة عميل جديد بتظهر في القائمة
- [ ] اقتراح طلبية التوريد بيجيب الأصناف الناقصة صح
- [ ] التقارير بتطلع أرقام منطقية بعد ما تعمل كام عملية بيع تجريبية
