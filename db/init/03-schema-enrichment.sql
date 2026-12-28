SET search_path TO academy, public;

ALTER TABLE users
    ADD COLUMN first_name TEXT,
    ADD COLUMN last_name TEXT,
    ADD COLUMN phone TEXT,
    ADD COLUMN email_confirmed_at TIMESTAMPTZ,
    ADD COLUMN last_login_at TIMESTAMPTZ,
    ADD COLUMN preferred_timezone TEXT NOT NULL DEFAULT 'Asia/Omsk',
    ADD COLUMN tags TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
    ADD CONSTRAINT chk_users_loyalty_points_nonnegative CHECK (loyalty_points >= 0);

ALTER TABLE addresses
    ADD COLUMN recipient_name TEXT,
    ADD COLUMN address_line_1 TEXT,
    ADD COLUMN address_line_2 TEXT,
    ADD COLUMN delivery_notes TEXT;

ALTER TABLE categories
    ADD COLUMN slug TEXT,
    ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE products
    ADD COLUMN cost_price NUMERIC(10, 2),
    ADD COLUMN currency_code CHAR(3) NOT NULL DEFAULT 'USD',
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN discontinued_at TIMESTAMPTZ,
    ADD COLUMN search_tags TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
    ADD COLUMN status TEXT NOT NULL DEFAULT 'active',
    ADD CONSTRAINT chk_products_price_nonnegative CHECK (price >= 0),
    ADD CONSTRAINT chk_products_cost_price_nonnegative CHECK (cost_price IS NULL OR cost_price >= 0),
    ADD CONSTRAINT chk_products_currency_len CHECK (char_length(currency_code) = 3);

ALTER TABLE product_variants
    ADD COLUMN barcode TEXT,
    ADD COLUMN stock_reserved INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    ADD CONSTRAINT chk_product_variants_stock_qty_nonnegative CHECK (stock_qty >= 0),
    ADD CONSTRAINT chk_product_variants_stock_reserved_nonnegative CHECK (stock_reserved >= 0);

ALTER TABLE discounts
    ADD COLUMN discount_code TEXT,
    ADD COLUMN min_order_amount NUMERIC(10, 2),
    ADD COLUMN combinable BOOLEAN NOT NULL DEFAULT FALSE,
    ADD CONSTRAINT chk_discounts_exactly_one_discount_value CHECK (num_nonnulls(percent_off, fixed_amount) = 1),
    ADD CONSTRAINT chk_discounts_percent_range CHECK (percent_off IS NULL OR percent_off BETWEEN 0 AND 100),
    ADD CONSTRAINT chk_discounts_fixed_amount_nonnegative CHECK (fixed_amount IS NULL OR fixed_amount >= 0),
    ADD CONSTRAINT chk_discounts_min_order_amount_nonnegative CHECK (min_order_amount IS NULL OR min_order_amount >= 0);

ALTER TABLE orders
    ADD COLUMN order_number TEXT,
    ADD COLUMN currency_code CHAR(3) NOT NULL DEFAULT 'USD',
    ADD COLUMN customer_note TEXT,
    ADD COLUMN internal_note TEXT,
    ADD COLUMN cancelled_at TIMESTAMPTZ,
    ADD CONSTRAINT chk_orders_currency_len CHECK (char_length(currency_code) = 3),
    ADD CONSTRAINT chk_orders_shipped_after_created CHECK (shipped_at IS NULL OR shipped_at >= created_at),
    ADD CONSTRAINT chk_orders_delivered_after_created CHECK (delivered_at IS NULL OR delivered_at >= created_at),
    ADD CONSTRAINT chk_orders_cancelled_after_created CHECK (cancelled_at IS NULL OR cancelled_at >= created_at);

ALTER TABLE order_items
    ADD COLUMN tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    ADD COLUMN note TEXT,
    ADD CONSTRAINT chk_order_items_quantity_positive CHECK (quantity > 0),
    ADD CONSTRAINT chk_order_items_unit_price_nonnegative CHECK (unit_price >= 0),
    ADD CONSTRAINT chk_order_items_line_discount_nonnegative CHECK (line_discount >= 0),
    ADD CONSTRAINT chk_order_items_tax_rate_range CHECK (tax_rate BETWEEN 0 AND 100);

ALTER TABLE payments
    ADD COLUMN provider_reference TEXT,
    ADD COLUMN fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN captured_at TIMESTAMPTZ,
    ADD COLUMN payment_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    ADD CONSTRAINT chk_payments_amount_nonnegative CHECK (amount >= 0),
    ADD CONSTRAINT chk_payments_fee_amount_nonnegative CHECK (fee_amount >= 0);

ALTER TABLE returns
    ADD COLUMN refund_amount NUMERIC(10, 2),
    ADD COLUMN resolution_note TEXT,
    ADD CONSTRAINT chk_returns_refund_amount_nonnegative CHECK (refund_amount IS NULL OR refund_amount >= 0);

ALTER TABLE inventory_events
    ADD COLUMN warehouse_code TEXT,
    ADD COLUMN metadata JSONB NOT NULL DEFAULT '{}'::JSONB;

CREATE TABLE suppliers (
    supplier_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_name TEXT NOT NULL,
    country_code CHAR(2) NOT NULL,
    contact_email TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE TABLE product_suppliers (
    product_id BIGINT NOT NULL REFERENCES products(product_id),
    supplier_id BIGINT NOT NULL REFERENCES suppliers(supplier_id),
    supplier_sku TEXT NOT NULL,
    last_cost NUMERIC(10, 2),
    supply_priority INTEGER NOT NULL DEFAULT 1,
    lead_time_days INTEGER,
    PRIMARY KEY (product_id, supplier_id),
    CONSTRAINT chk_product_suppliers_last_cost_nonnegative CHECK (last_cost IS NULL OR last_cost >= 0),
    CONSTRAINT chk_product_suppliers_priority_positive CHECK (supply_priority > 0),
    CONSTRAINT chk_product_suppliers_lead_time_nonnegative CHECK (lead_time_days IS NULL OR lead_time_days >= 0)
);

CREATE TABLE product_reviews (
    review_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(product_id),
    user_id BIGINT NOT NULL REFERENCES users(user_id),
    review_rating NUMERIC(3, 2) NOT NULL,
    review_title TEXT,
    review_body TEXT,
    created_at TIMESTAMPTZ NOT NULL,
    is_verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
    helpful_votes INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT chk_product_reviews_rating_range CHECK (review_rating BETWEEN 0 AND 5),
    CONSTRAINT chk_product_reviews_helpful_votes_nonnegative CHECK (helpful_votes >= 0)
);

CREATE TABLE price_history (
    price_history_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(product_id),
    valid_from TIMESTAMPTZ NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    change_reason TEXT NOT NULL,
    CONSTRAINT chk_price_history_price_nonnegative CHECK (price >= 0)
);

CREATE TABLE order_status_history (
    history_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(order_id),
    order_status TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL,
    changed_by TEXT NOT NULL,
    note TEXT
);

CREATE TABLE wishlist_items (
    wishlist_item_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(user_id),
    product_id BIGINT NOT NULL REFERENCES products(product_id),
    added_at TIMESTAMPTZ NOT NULL,
    note TEXT,
    priority SMALLINT NOT NULL DEFAULT 3,
    CONSTRAINT uq_wishlist_user_product UNIQUE (user_id, product_id),
    CONSTRAINT chk_wishlist_priority_range CHECK (priority BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX idx_users_email_lower_unique ON users (lower(email));
CREATE UNIQUE INDEX idx_addresses_one_primary_per_user ON addresses (user_id) WHERE is_primary;
CREATE UNIQUE INDEX idx_categories_slug_unique ON categories (slug) WHERE slug IS NOT NULL;
CREATE UNIQUE INDEX idx_products_sku_unique ON products (sku);
CREATE UNIQUE INDEX idx_product_variants_code_unique ON product_variants (variant_code);
CREATE UNIQUE INDEX idx_discounts_code_unique ON discounts (discount_code) WHERE discount_code IS NOT NULL;
CREATE UNIQUE INDEX idx_orders_order_number_unique ON orders (order_number) WHERE order_number IS NOT NULL;

CREATE INDEX idx_users_profile_gin ON users USING GIN (profile);
CREATE INDEX idx_users_tags_gin ON users USING GIN (tags);
CREATE INDEX idx_products_attributes_gin ON products USING GIN (attributes);
CREATE INDEX idx_products_search_tags_gin ON products USING GIN (search_tags);
CREATE INDEX idx_product_reviews_product_created_at ON product_reviews(product_id, created_at);
CREATE INDEX idx_price_history_product_valid_from ON price_history(product_id, valid_from);
CREATE INDEX idx_order_status_history_order_changed_at ON order_status_history(order_id, changed_at);
CREATE INDEX idx_wishlist_items_user_added_at ON wishlist_items(user_id, added_at);
