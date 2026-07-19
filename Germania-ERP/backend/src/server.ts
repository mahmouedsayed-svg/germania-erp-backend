import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes';
import productRoutes from './routes/productRoutes';
import invoiceRoutes from './routes/invoiceRoutes';
import customerRoutes from './routes/customerRoutes';
import purchaseOrderRoutes from './routes/purchaseOrderRoutes';
import reportRoutes from './routes/reportRoutes';
import subscriptionRoutes from './routes/subscriptionRoutes';
import { errorHandler } from './middleware/errorHandler';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'Germania-ERP backend' }));

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/purchase-orders', purchaseOrderRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/subscription', subscriptionRoutes);

// أي مسار مش موجود
app.use((req, res) => res.status(404).json({ error: `المسار ${req.path} غير موجود` }));

// لازم يكون آخر middleware مضاف (بيلتقط أي خطأ حصل في أي route فات)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Germania-ERP backend شغال على http://localhost:${PORT}`);
});
