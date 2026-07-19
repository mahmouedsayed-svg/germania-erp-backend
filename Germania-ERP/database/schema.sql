-- ============================================================
-- Germania-ERP — Database Schema (PostgreSQL)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE branches (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          VARCHAR(120) NOT NULL,
  address       TEXT,
  phone         VARCHAR(30),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id     UUID REFERENCES branches(id) ON DELETE SET NULL,
  full_name     VARCHAR(120) NOT NULL,
  username      VARCHAR(60) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL DEFAULT 'cashier' CHECK (role IN ('admin','manager','cashier')),
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE suppliers (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          VARCHAR(150) NOT NULL,
  phone         VARCHAR(30),
  whatsapp      VARCHAR(30),
  notes         TEXT,
  rating        SMALLINT DEFAULT 3 CHECK (rating BETWEEN 1 AND 5),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE products (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sku               VARCHAR(60) UNIQUE NOT NULL,
  name              VARCHAR(180) NOT NULL,
  brand             VARCHAR(80),
  category_id       INTEGER REFERENCES categories(id),
  viscosity         VARCHAR(20),
  unit              VARCHAR(20) NOT NULL DEFAULT 'قطعة',
  cost_price        NUMERIC(12,2) NOT NULL DEFAULT 0,
  sale_price        NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock_qty         NUMERIC(12,2) NOT NULL DEFAULT 0,
  reorder_threshold NUMERIC(12,2) NOT NULL DEFAULT 5,
  preferred_supplier_id UUID REFERENCES suppliers(id),
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_stock ON products(stock_qty);
CREATE INDEX idx_products_brand ON products(brand);
CREATE INDEX idx_products_name ON products USING gin (to_tsvector('simple', name));

CREATE TABLE product_suppliers (
  product_id    UUID REFERENCES products(id) ON DELETE CASCADE,
  supplier_id   UUID REFERENCES suppliers(id) ON DELETE CASCADE,
  supply_price  NUMERIC(12,2),
  lead_time_days SMALLINT DEFAULT 1,
  PRIMARY KEY (product_id, supplier_id)
);

CREATE TABLE customers (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          VARCHAR(150) NOT NULL,
  phone         VARCHAR(30),
  is_company    BOOLEAN NOT NULL DEFAULT false,
  tax_id        VARCHAR(40),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE invoices (
  id              UUID PRIMARY KEY,
  branch_id       UUID REFERENCES branches(id),
  cashier_id      UUID REFERENCES users(id),
  customer_id     UUID REFERENCES customers(id),
  invoice_number  SERIAL,
  total_amount    NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_method  VARCHAR(20) NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash','instapay','card','deferred')),
  created_offline_at TIMESTAMPTZ NOT NULL,
  synced_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  status          VARCHAR(20) NOT NULL DEFAULT 'synced' CHECK (status IN ('synced','void'))
);

CREATE TABLE invoice_items (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id    UUID REFERENCES invoices(id) ON DELETE CASCADE,
  product_id    UUID REFERENCES products(id),
  qty           NUMERIC(12,2) NOT NULL,
  unit_price    NUMERIC(12,2) NOT NULL,
  line_total    NUMERIC(12,2) NOT NULL
);

CREATE TABLE used_oil_collections (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id       UUID REFERENCES branches(id),
  invoice_id      UUID REFERENCES invoices(id),
  liters_collected NUMERIC(10,2) NOT NULL,
  disposal_status VARCHAR(20) NOT NULL DEFAULT 'stored' CHECK (disposal_status IN ('stored','sold','disposed')),
  collected_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes           TEXT
);

CREATE TABLE sync_log (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id       UUID REFERENCES branches(id),
  device_id       VARCHAR(80) NOT NULL,
  invoices_count  INTEGER NOT NULL DEFAULT 0,
  synced_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_products_updated
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE OR REPLACE FUNCTION deduct_stock() RETURNS TRIGGER AS $$
BEGIN
  UPDATE products SET stock_qty = stock_qty - NEW.qty WHERE id = NEW.product_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_invoice_items_deduct
AFTER INSERT ON invoice_items
FOR EACH ROW EXECUTE FUNCTION deduct_stock();

CREATE VIEW low_stock_alerts AS
SELECT
  p.id, p.sku, p.name, p.brand, p.stock_qty, p.reorder_threshold,
  s.name AS preferred_supplier_name, s.phone AS preferred_supplier_phone
FROM products p
LEFT JOIN suppliers s ON s.id = p.preferred_supplier_id
WHERE p.stock_qty <= p.reorder_threshold AND p.is_active = true
ORDER BY (p.stock_qty - p.reorder_threshold) ASC;

CREATE VIEW smart_supplier_suggestions AS
SELECT
  la.id AS product_id, la.name AS product_name, la.stock_qty, la.reorder_threshold,
  ps.supplier_id, s.name AS supplier_name, s.phone, s.whatsapp,
  ps.supply_price, ps.lead_time_days
FROM low_stock_alerts la
JOIN product_suppliers ps ON ps.product_id = la.id
JOIN suppliers s ON s.id = ps.supplier_id
ORDER BY la.id, ps.supply_price ASC;

-- ============================================================
-- إضافات احترافية: طلبات التوريد + الاشتراك (لتوسّع النظام لاحقاً)
-- ============================================================

-- ------------------------------------------------------------
-- طلبات التوريد (Purchase Orders) — يدوي أو مقترح تلقائياً من تنبيهات النفاد
-- ------------------------------------------------------------
CREATE TABLE purchase_orders (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id     UUID REFERENCES branches(id),
  supplier_id   UUID REFERENCES suppliers(id),
  status        VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','received','cancelled')),
  total_estimated NUMERIC(12,2) NOT NULL DEFAULT 0,
  source        VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','auto_suggestion')),
  created_by    UUID REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at       TIMESTAMPTZ,
  received_at   TIMESTAMPTZ
);

CREATE TABLE purchase_order_items (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id        UUID REFERENCES products(id),
  qty_requested     NUMERIC(12,2) NOT NULL,
  estimated_unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------
-- الاشتراك (لو المشروع اتحول مستقبلاً لخدمة SaaS تُباع لمحلات تانية)
-- ملحوظة: الجدول ده بنية بيانات بس — مفيش بوابة دفع فعلية متكاملة
-- (Paymob/Fawry) لأن ده محتاج حساب تاجر حقيقي باسمك أولاً.
-- ------------------------------------------------------------
CREATE TABLE subscriptions (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id         UUID REFERENCES branches(id),
  plan_name         VARCHAR(60) NOT NULL DEFAULT 'standard',
  monthly_price     NUMERIC(10,2) NOT NULL DEFAULT 300.00,
  trial_ends_at     TIMESTAMPTZ,
  status            VARCHAR(20) NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing','active','past_due','cancelled')),
  current_period_end TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- View: اقتراح طلبية تلقائي (كل صنف تحت حد التنبيه + الكمية المقترحة لتوصل لضعف الحد)
-- ------------------------------------------------------------
CREATE VIEW suggested_purchase_order AS
SELECT
  p.id AS product_id, p.name, p.brand, p.stock_qty, p.reorder_threshold,
  GREATEST((p.reorder_threshold * 2) - p.stock_qty, 0) AS suggested_qty,
  p.preferred_supplier_id, s.name AS supplier_name
FROM products p
LEFT JOIN suppliers s ON s.id = p.preferred_supplier_id
WHERE p.stock_qty <= p.reorder_threshold AND p.is_active = true;

-- ============================================================
-- سجل المدفوعات (لأي محاولة دفع، ناجحة أو فاشلة، من بوابة الدفع)
-- ============================================================
CREATE TABLE payments (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID REFERENCES subscriptions(id),
  branch_id       UUID REFERENCES branches(id),
  amount          NUMERIC(10,2) NOT NULL,
  provider        VARCHAR(30) NOT NULL DEFAULT 'paymob',
  provider_order_id VARCHAR(80),
  status          VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed')),
  raw_response    JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
