SET search_path TO academy, public;

UPDATE users
SET first_name = split_part(full_name, ' ', 1),
    last_name = split_part(full_name, ' ', 2);

UPDATE users
SET email = 'olga.smirnova@example.com'
WHERE user_id = 7;

UPDATE users
SET phone = CASE user_id
        WHEN 1 THEN '+7-913-000-0001'
        WHEN 2 THEN '+7-923-000-0002'
        WHEN 3 THEN '+7-495-000-0003'
        WHEN 4 THEN '+7-913-000-0004'
        WHEN 5 THEN '+7-701-000-0005'
        WHEN 6 THEN '+7-913-000-0006'
        WHEN 7 THEN '+7-913-000-0007'
        WHEN 8 THEN '+7-913-000-0008'
    END,
    email_confirmed_at = CASE user_id
        WHEN 1 THEN TIMESTAMPTZ '2024-01-10 10:00:00+06'
        WHEN 2 THEN TIMESTAMPTZ '2024-01-12 16:10:00+06'
        WHEN 3 THEN TIMESTAMPTZ '2024-02-02 09:15:00+06'
        WHEN 4 THEN TIMESTAMPTZ '2024-02-14 10:20:00+06'
        WHEN 5 THEN TIMESTAMPTZ '2024-02-21 12:00:00+06'
        WHEN 6 THEN TIMESTAMPTZ '2024-03-03 13:05:00+06'
        WHEN 7 THEN TIMESTAMPTZ '2024-03-05 17:00:00+06'
        WHEN 8 THEN TIMESTAMPTZ '2024-03-07 12:30:00+06'
    END,
    last_login_at = CASE user_id
        WHEN 1 THEN TIMESTAMPTZ '2024-04-05 08:15:00+06'
        WHEN 2 THEN TIMESTAMPTZ '2024-04-01 18:40:00+06'
        WHEN 3 THEN TIMESTAMPTZ '2024-02-18 20:05:00+06'
        WHEN 4 THEN TIMESTAMPTZ '2024-04-06 22:10:00+06'
        WHEN 5 THEN TIMESTAMPTZ '2024-04-03 07:55:00+06'
        WHEN 6 THEN TIMESTAMPTZ '2024-04-04 14:30:00+06'
        WHEN 7 THEN TIMESTAMPTZ '2024-03-28 09:45:00+06'
        WHEN 8 THEN TIMESTAMPTZ '2024-04-06 11:11:00+06'
    END,
    preferred_timezone = CASE user_id
        WHEN 5 THEN 'Asia/Almaty'
        ELSE 'Asia/Omsk'
    END,
    tags = CASE user_id
        WHEN 1 THEN ARRAY['vip', 'frequent-buyer']
        WHEN 2 THEN ARRAY['office-customer']
        WHEN 3 THEN ARRAY['inactive', 'trial']
        WHEN 4 THEN ARRAY['vip', 'high-aov']
        WHEN 5 THEN ARRAY['new', 'cross-border']
        WHEN 6 THEN ARRAY['repeat-buyer', 'accessories']
        WHEN 7 THEN ARRAY['inactive', 'newsletter']
        WHEN 8 THEN ARRAY['student', 'first-device']
    END,
    profile = profile || CASE user_id
        WHEN 1 THEN '{"channels":["email","push"],"favorite_categories":["Laptops","Accessories"],"preferred_currency":"USD"}'::jsonb
        WHEN 2 THEN '{"channels":["email"],"favorite_categories":["Office"],"preferred_currency":"USD"}'::jsonb
        WHEN 3 THEN '{"channels":["email"],"favorite_categories":["Accessories"],"preferred_currency":"USD"}'::jsonb
        WHEN 4 THEN '{"channels":["email","sms","push"],"favorite_categories":["Laptops","Office"],"preferred_currency":"USD"}'::jsonb
        WHEN 5 THEN '{"channels":["email","sms"],"favorite_categories":["Home"],"preferred_currency":"USD"}'::jsonb
        WHEN 6 THEN '{"channels":["email"],"favorite_categories":["Accessories","Home"],"preferred_currency":"USD"}'::jsonb
        WHEN 7 THEN '{"channels":["email"],"favorite_categories":["Office"],"preferred_currency":"USD"}'::jsonb
        WHEN 8 THEN '{"channels":["push"],"favorite_categories":["Laptops","Accessories"],"preferred_currency":"USD"}'::jsonb
    END
WHERE user_id BETWEEN 1 AND 8;

INSERT INTO users (
    email, full_name, birth_date, registered_at, is_active, loyalty_points, profile,
    first_name, last_name, phone, email_confirmed_at, last_login_at, preferred_timezone, tags
) VALUES
('rita.kozlova@EXAMPLE.COM', 'Рита Козлова', '1995-05-14', '2024-03-09 09:45:00+06', TRUE, 44, '{"segment":"silver","preferred_language":"ru","channels":["email"]}'::jsonb, 'Рита', 'Козлова', '+7-913-000-0009', '2024-03-09 10:00:00+06', '2024-04-05 19:30:00+06', 'Asia/Omsk', ARRAY['newsletter', 'monitors']),
('maxim.egorov@example.com', 'Максим Егоров', NULL, '2024-03-10 12:15:00+06', FALSE, 305, '{"segment":"gold","preferred_language":"ru","channels":["email","sms"]}'::jsonb, 'Максим', 'Егоров', '+7-913-000-0010', '2024-03-10 12:20:00+06', '2024-03-29 21:10:00+06', 'Asia/Omsk', ARRAY['inactive', 'high-value']),
('alina.voronina@example.com', 'Алина Воронина', '1998-08-02', '2024-03-12 08:00:00+06', TRUE, 61, '{"segment":"silver","preferred_language":"ru","channels":["email","push"]}'::jsonb, 'Алина', 'Воронина', '+7-913-000-0011', '2024-03-12 08:05:00+06', '2024-04-04 09:25:00+06', 'Asia/Omsk', ARRAY['desk', 'workspace']),
('pavel.belov@example.com', 'Павел Белов', NULL, '2024-03-15 17:45:00+06', TRUE, 5, '{"segment":"new","preferred_language":"ru","channels":["email"]}'::jsonb, 'Павел', 'Белов', '+7-913-000-0012', '2024-03-15 18:00:00+06', '2024-04-01 08:00:00+06', 'Asia/Omsk', ARRAY['new']),
('svetlana.lee@example.com', 'Светлана Ли', '1992-10-30', '2024-03-17 11:20:00+06', TRUE, 0, '{"segment":"new","preferred_language":"ru","channels":["email","push"]}'::jsonb, 'Светлана', 'Ли', '+7-701-000-0013', '2024-03-17 11:30:00+06', '2024-04-05 10:10:00+06', 'Asia/Almaty', ARRAY['lighting', 'cross-border']),
('roman.nikitin@example.com', 'Роман Никитин', '1987-01-08', '2024-03-20 13:00:00+06', FALSE, 77, '{"segment":"bronze","preferred_language":"ru","channels":["email"]}'::jsonb, 'Роман', 'Никитин', '+7-913-000-0014', '2024-03-20 13:10:00+06', NULL, 'Asia/Omsk', ARRAY['inactive']),
('denis.belkin@example.com', 'Денис Белкин', '1990-06-01', '2024-03-22 21:00:00+06', TRUE, 500, '{"segment":"platinum","preferred_language":"ru","vip":true,"channels":["email","sms","push"]}'::jsonb, 'Денис', 'Белкин', '+7-913-000-0015', '2024-03-22 21:15:00+06', '2024-04-06 23:50:00+06', 'Asia/Omsk', ARRAY['vip', 'enterprise', 'monitor-lover']);

UPDATE addresses AS a
SET recipient_name = u.full_name,
    address_line_1 = CASE a.address_id
        WHEN 1 THEN 'Lenina 10'
        WHEN 2 THEN 'Respubliki 55'
        WHEN 3 THEN 'Krasny Prospekt 24'
        WHEN 4 THEN 'Tverskaya 1'
        WHEN 5 THEN 'Mira 42'
        WHEN 6 THEN 'Abylay Khan 88'
        WHEN 7 THEN 'Sovetskaya 7'
        WHEN 8 THEN 'Maslennikova 14'
    END,
    address_line_2 = CASE a.address_id
        WHEN 1 THEN 'apartment 45'
        WHEN 2 THEN 'office 8'
        WHEN 4 THEN 'building B'
        WHEN 6 THEN 'flat 19'
        ELSE NULL
    END,
    delivery_notes = CASE a.address_id
        WHEN 1 THEN 'Call before arrival'
        WHEN 3 THEN 'Business hours only'
        WHEN 5 THEN 'Leave at reception'
        WHEN 8 THEN 'Dormitory entrance'
        ELSE NULL
    END
FROM users AS u
WHERE u.user_id = a.user_id;

INSERT INTO addresses (
    user_id, city, region, country_code, postal_code, is_primary, created_at,
    recipient_name, address_line_1, address_line_2, delivery_notes
) VALUES
(9, 'Omsk', 'Omsk Oblast', 'RU', '644070', TRUE, '2024-03-09 10:10:00+06', 'Рита Козлова', 'Mayakovskogo 18', 'apartment 12', 'Courier after 19:00'),
(10, 'Moscow', 'Moscow', 'RU', '101000', TRUE, '2024-03-10 12:30:00+06', 'Максим Егоров', 'Sadovaya 5', NULL, 'Intercom is broken'),
(11, 'Novosibirsk', 'Novosibirsk Oblast', 'RU', '630090', TRUE, '2024-03-12 08:20:00+06', 'Алина Воронина', 'Akademika Lavrentyeva 12', 'apartment 7', NULL),
(11, 'Novosibirsk', 'Novosibirsk Oblast', 'RU', '630091', FALSE, '2024-03-20 09:20:00+06', 'Алина Воронина', 'Kirova 77', NULL, 'Office delivery'),
(13, 'Almaty', NULL, 'KZ', '050010', TRUE, '2024-03-17 11:35:00+06', 'Светлана Ли', 'Dostyk 120', NULL, NULL),
(14, 'Omsk', 'Omsk Oblast', 'RU', '644024', TRUE, '2024-03-20 13:30:00+06', 'Роман Никитин', 'Karl Marx 91', 'apartment 2', NULL),
(15, 'Tyumen', 'Tyumen Oblast', 'RU', '625048', TRUE, '2024-03-22 21:20:00+06', 'Денис Белкин', 'Pervomayskaya 33', 'business center Sirius', 'Security desk on floor 1'),
(15, 'Saint Petersburg', 'Saint Petersburg', 'RU', '191025', FALSE, '2024-03-28 10:00:00+06', 'Денис Белкин', 'Nevsky 88', NULL, 'Temporary project site');

UPDATE categories
SET slug = CASE category_id
        WHEN 1 THEN 'electronics'
        WHEN 2 THEN 'laptops'
        WHEN 3 THEN 'accessories'
        WHEN 4 THEN 'home'
        WHEN 5 THEN 'office'
        WHEN 6 THEN 'clearance'
    END,
    sort_order = CASE category_id
        WHEN 1 THEN 10
        WHEN 2 THEN 20
        WHEN 3 THEN 30
        WHEN 4 THEN 40
        WHEN 5 THEN 50
        WHEN 6 THEN 999
    END;

INSERT INTO categories (category_name, parent_category_id, is_active, slug, sort_order) VALUES
('Monitors', 1, TRUE, 'monitors', 25),
('Desks', 4, TRUE, 'desks', 45),
('Stationery', 5, TRUE, 'stationery', 55);
UPDATE products
SET cost_price = CASE product_id
        WHEN 1 THEN 640.00
        WHEN 2 THEN 980.00
        WHEN 3 THEN 12.00
        WHEN 4 THEN 11.20
        WHEN 5 THEN 41.50
        WHEN 6 THEN 19.00
        WHEN 7 THEN 210.00
        WHEN 8 THEN 25.00
        WHEN 9 THEN NULL
    END,
    created_at = CASE product_id
        WHEN 1 THEN TIMESTAMPTZ '2023-08-20 09:00:00+06'
        WHEN 2 THEN TIMESTAMPTZ '2023-12-10 09:00:00+06'
        WHEN 3 THEN TIMESTAMPTZ '2023-03-01 10:00:00+06'
        WHEN 4 THEN TIMESTAMPTZ '2023-03-02 10:00:00+06'
        WHEN 5 THEN TIMESTAMPTZ '2022-09-20 12:00:00+06'
        WHEN 6 THEN TIMESTAMPTZ '2021-05-01 12:00:00+06'
        WHEN 7 THEN TIMESTAMPTZ '2023-10-30 16:00:00+06'
        WHEN 8 THEN TIMESTAMPTZ '2020-01-15 09:00:00+06'
        WHEN 9 THEN TIMESTAMPTZ '2024-02-28 08:00:00+06'
    END,
    search_tags = CASE product_id
        WHEN 1 THEN ARRAY['laptop', 'portable', 'work']
        WHEN 2 THEN ARRAY['laptop', 'pro', 'creator']
        WHEN 3 THEN ARRAY['mouse', 'wireless', 'accessory']
        WHEN 4 THEN ARRAY['mouse', 'wired', 'accessory']
        WHEN 5 THEN ARRAY['keyboard', 'office', 'ru-layout']
        WHEN 6 THEN ARRAY['lamp', 'home', 'lighting']
        WHEN 7 THEN ARRAY['chair', 'office', 'ergonomics']
        WHEN 8 THEN ARRAY['dock', 'clearance', 'legacy']
        WHEN 9 THEN ARRAY['surprise', 'gift']
    END,
    status = CASE product_id
        WHEN 8 THEN 'archived'
        WHEN 9 THEN 'draft'
        ELSE 'active'
    END,
    discontinued_at = CASE product_id
        WHEN 8 THEN TIMESTAMPTZ '2024-03-01 00:00:00+06'
        ELSE NULL
    END,
    attributes = CASE product_id
        WHEN 1 THEN attributes || '{"os":"linux","screen_size":13}'::jsonb
        WHEN 2 THEN attributes || '{"os":"linux","screen_size":15}'::jsonb
        WHEN 3 THEN attributes || '{"dpi":1600}'::jsonb
        WHEN 4 THEN attributes || '{"dpi":1200}'::jsonb
        WHEN 5 THEN attributes || '{"switch":"scissor"}'::jsonb
        WHEN 6 THEN attributes || '{"bulb_included":true}'::jsonb
        WHEN 7 THEN attributes || '{"assembly_required":true}'::jsonb
        WHEN 8 THEN attributes || '{"legacy":true}'::jsonb
        WHEN 9 THEN attributes || '{"mystery_level":"high"}'::jsonb
    END;

INSERT INTO products (
    category_id, sku, product_name, price, rating, released_on, is_archived, attributes,
    cost_price, currency_code, created_at, discontinued_at, search_tags, status
) VALUES
(7, 'MON-600', 'ViewMax 27', 320.00, 4.60, '2024-02-12', FALSE, '{"brand":"ViewMax","resolution":"2560x1440","refresh_hz":75}'::jsonb, 205.00, 'USD', '2024-01-10 10:00:00+06', NULL, ARRAY['monitor', '27-inch', 'workspace'], 'active'),
(7, 'MON-610', 'ViewMax 24', 199.00, 4.20, '2024-01-20', FALSE, '{"brand":"ViewMax","resolution":"1920x1080","refresh_hz":60}'::jsonb, 132.00, 'USD', '2024-01-05 10:00:00+06', NULL, ARRAY['monitor', '24-inch', 'budget'], 'active'),
(8, 'DSK-700', 'FlexDesk Mini', 320.00, 4.60, '2024-02-25', FALSE, '{"brand":"FlexDesk","material":"bamboo","motorized":false}'::jsonb, 190.00, 'USD', '2024-02-01 09:00:00+06', NULL, ARRAY['desk', 'workspace', 'compact'], 'active'),
(3, 'CAB-710', 'Flux Cable', 15.00, NULL, '2024-01-05', FALSE, '{"brand":"Flux","length_m":2,"connector":"usb-c"}'::jsonb, 4.00, 'USD', '2023-12-20 11:00:00+06', NULL, ARRAY['cable', 'usb-c', 'accessory'], 'active'),
(9, 'STA-720', 'Memo Notebook', 15.00, 4.80, '2024-02-10', FALSE, '{"brand":"Memo","pages":120,"format":"A5"}'::jsonb, 3.20, 'USD', '2024-01-22 11:00:00+06', NULL, ARRAY['stationery', 'notebook', 'office'], 'active'),
(3, 'HUB-730', 'DockMini USB-C Hub', 79.90, 4.40, '2024-02-28', FALSE, '{"brand":"DockMini","ports":["usb-c","hdmi","usb-a"]}'::jsonb, 38.00, 'USD', '2024-02-01 15:00:00+06', NULL, ARRAY['hub', 'usb-c', 'dock'], 'active'),
(4, 'LMP-740', 'Aurora Lamp', 45.00, 3.80, '2024-03-15', FALSE, '{"brand":"Aurora","energy_class":"A+"}'::jsonb, 18.50, 'USD', '2024-03-01 09:30:00+06', NULL, ARRAY['lamp', 'lighting', 'home'], 'active'),
(5, 'CHR-750', 'Ergo Chair Lite', 320.00, 4.60, '2024-03-10', FALSE, '{"brand":"SitRight","max_weight_kg":100}'::jsonb, 180.00, 'USD', '2024-02-18 14:00:00+06', NULL, ARRAY['chair', 'office', 'budget-ergonomics'], 'active'),
(3, 'SSD-760', 'Capsule SSD', 129.90, 4.90, '2024-03-05', FALSE, '{"brand":"Capsule","capacity_gb":1000,"interface":"usb-c"}'::jsonb, 82.00, 'USD', '2024-02-20 13:00:00+06', NULL, ARRAY['storage', 'ssd', 'portable'], 'active');

UPDATE product_variants
SET barcode = CASE variant_id
        WHEN 1 THEN '100000000001'
        WHEN 2 THEN '100000000002'
        WHEN 3 THEN '100000000003'
        WHEN 4 THEN '100000000004'
        WHEN 5 THEN '100000000005'
        WHEN 6 THEN '100000000006'
        WHEN 7 THEN '100000000007'
        WHEN 8 THEN '100000000008'
        WHEN 9 THEN '100000000009'
        WHEN 10 THEN '100000000010'
        WHEN 11 THEN '100000000011'
    END,
    stock_reserved = CASE variant_id
        WHEN 1 THEN 2
        WHEN 2 THEN 0
        WHEN 3 THEN 1
        WHEN 4 THEN 4
        WHEN 5 THEN 2
        WHEN 6 THEN 1
        WHEN 7 THEN 3
        WHEN 8 THEN 6
        WHEN 9 THEN 2
        WHEN 10 THEN 0
        WHEN 11 THEN 10
    END,
    metadata = CASE variant_id
        WHEN 1 THEN '{"warehouse_bin":"A-01-01","restock_threshold":3}'::jsonb
        WHEN 2 THEN '{"warehouse_bin":"A-01-02","restock_threshold":2}'::jsonb
        WHEN 3 THEN '{"warehouse_bin":"A-02-01","restock_threshold":2}'::jsonb
        WHEN 4 THEN '{"warehouse_bin":"B-01-01","restock_threshold":20}'::jsonb
        WHEN 5 THEN '{"warehouse_bin":"B-01-02","restock_threshold":15}'::jsonb
        WHEN 6 THEN '{"warehouse_bin":"B-02-01","restock_threshold":10}'::jsonb
        WHEN 7 THEN '{"warehouse_bin":"B-03-01","restock_threshold":5}'::jsonb
        WHEN 8 THEN '{"warehouse_bin":"C-01-01","restock_threshold":8}'::jsonb
        WHEN 9 THEN '{"warehouse_bin":"C-02-01","restock_threshold":2}'::jsonb
        WHEN 10 THEN '{"warehouse_bin":"C-03-01","restock_threshold":1}'::jsonb
        WHEN 11 THEN '{"warehouse_bin":"D-01-01","restock_threshold":30}'::jsonb
    END;

INSERT INTO product_variants (
    product_id, variant_code, color, size_label, stock_qty, is_default, barcode, stock_reserved, metadata
) VALUES
(10, 'MON-600-BLK', 'black', '27-inch', 14, TRUE, '100000000012', 3, '{"warehouse_bin":"E-01-01","restock_threshold":4}'::jsonb),
(10, 'MON-600-WHT', 'white', '27-inch', 6, FALSE, '100000000013', 1, '{"warehouse_bin":"E-01-02","restock_threshold":2}'::jsonb),
(11, 'MON-610-BLK', 'black', '24-inch', 22, TRUE, '100000000014', 5, '{"warehouse_bin":"E-02-01","restock_threshold":6}'::jsonb),
(12, 'DSK-700-OAK', 'oak', '120x60', 7, TRUE, '100000000015', 1, '{"warehouse_bin":"F-01-01","restock_threshold":2}'::jsonb),
(12, 'DSK-700-WHT', 'white', '120x60', 3, FALSE, '100000000016', 1, '{"warehouse_bin":"F-01-02","restock_threshold":2}'::jsonb),
(13, 'CAB-710-WHT', 'white', '2m', 250, TRUE, '100000000017', 8, '{"warehouse_bin":"B-04-01","restock_threshold":50}'::jsonb),
(13, 'CAB-710-BLK', 'black', '2m', 180, FALSE, '100000000018', 10, '{"warehouse_bin":"B-04-02","restock_threshold":50}'::jsonb),
(14, 'STA-720-STD', 'green', 'A5', 300, TRUE, '100000000019', 20, '{"warehouse_bin":"G-01-01","restock_threshold":80}'::jsonb),
(15, 'HUB-730-GRY', 'gray', NULL, 17, TRUE, '100000000020', 2, '{"warehouse_bin":"B-05-01","restock_threshold":4}'::jsonb),
(15, 'HUB-730-BLK', 'black', NULL, 9, FALSE, '100000000021', 1, '{"warehouse_bin":"B-05-02","restock_threshold":4}'::jsonb),
(16, 'LMP-740-SND', 'sand', NULL, 31, TRUE, '100000000022', 4, '{"warehouse_bin":"C-04-01","restock_threshold":10}'::jsonb),
(17, 'CHR-750-GRY', 'gray', NULL, 12, TRUE, '100000000023', 2, '{"warehouse_bin":"C-05-01","restock_threshold":3}'::jsonb),
(18, 'SSD-760-1TB', 'space-gray', '1TB', 27, TRUE, '100000000024', 3, '{"warehouse_bin":"B-06-01","restock_threshold":6}'::jsonb),
(18, 'SSD-760-2TB', 'space-gray', '2TB', 11, FALSE, '100000000025', 2, '{"warehouse_bin":"B-06-02","restock_threshold":4}'::jsonb);

UPDATE discounts
SET discount_code = CASE discount_id
        WHEN 1 THEN 'WINTER10'
        WHEN 2 THEN 'VIP50'
        WHEN 3 THEN 'SPRING15'
    END,
    min_order_amount = CASE discount_id
        WHEN 1 THEN 100.00
        WHEN 2 THEN 500.00
        WHEN 3 THEN 80.00
    END,
    combinable = CASE discount_id
        WHEN 2 THEN FALSE
        ELSE TRUE
    END;

INSERT INTO discounts (
    discount_name, percent_off, fixed_amount, starts_at, ends_at, is_active,
    discount_code, min_order_amount, combinable
) VALUES
('Welcome Discount', NULL, 5.00, '2024-03-01 00:00:00+06', NULL, TRUE, 'WELCOME5', 20.00, FALSE),
('Monitor Week', 10.00, NULL, '2024-03-20 00:00:00+06', '2024-04-20 00:00:00+06', TRUE, 'MONITOR10', 150.00, TRUE);

UPDATE orders
SET order_number = CASE order_id
        WHEN 1 THEN 'ORD-2024-0001'
        WHEN 2 THEN 'ORD-2024-0002'
        WHEN 3 THEN 'ORD-2024-0003'
        WHEN 4 THEN 'ORD-2024-0004'
        WHEN 5 THEN 'ORD-2024-0005'
        WHEN 6 THEN 'ORD-2024-0006'
        WHEN 7 THEN 'ORD-2024-0007'
        WHEN 8 THEN 'ORD-2024-0008'
    END,
    customer_note = COALESCE(notes, customer_note),
    internal_note = CASE order_id
        WHEN 1 THEN 'High-value order'
        WHEN 2 THEN 'Awaiting bank confirmation'
        WHEN 3 THEN 'VIP routing'
        WHEN 4 THEN 'Cancelled before picking'
        WHEN 5 THEN 'Promo order'
        WHEN 6 THEN 'Legacy inventory check'
        WHEN 7 THEN 'First-time buyer'
        WHEN 8 THEN 'Delivery tracking mismatch'
    END,
    cancelled_at = CASE order_id
        WHEN 4 THEN TIMESTAMPTZ '2024-03-08 21:00:00+06'
        ELSE NULL
    END,
    currency_code = 'USD';

INSERT INTO orders (
    user_id, shipping_address_id, order_status, created_at, shipped_at, delivered_at, discount_id, notes,
    order_number, currency_code, customer_note, internal_note, cancelled_at
) VALUES
(9, 9, 'processing', '2024-03-22 10:20:00+06', NULL, NULL, 5, 'Monitor purchase in progress', 'ORD-2024-0009', 'USD', 'Please keep boxes intact', 'Fraud score: low', NULL),
(10, 10, 'delivered', '2024-03-23 08:00:00+06', '2024-03-23 17:00:00+06', '2024-03-25 11:30:00+06', NULL, 'Evening delivery requested', 'ORD-2024-0010', 'USD', 'Leave at concierge', 'Manual review passed', NULL),
(11, 11, 'paid', '2024-03-24 14:10:00+06', NULL, NULL, 4, 'Desk bundle order', 'ORD-2024-0011', 'USD', 'Need invoice copy', 'Split payment attempt failed once', NULL),
(12, NULL, 'new', '2024-03-25 09:00:00+06', NULL, NULL, NULL, NULL, 'ORD-2024-0012', 'USD', NULL, 'Address not confirmed yet', NULL),
(13, 13, 'delivered', '2024-03-27 16:45:00+06', '2024-03-28 09:00:00+06', '2024-03-31 18:15:00+06', 4, 'Lighting refresh order', 'ORD-2024-0013', 'USD', 'Call ten minutes before delivery', 'Cross-border tax reviewed', NULL),
(14, 14, 'cancelled', '2024-04-01 13:20:00+06', NULL, NULL, NULL, 'Order cancelled same day', 'ORD-2024-0014', 'USD', 'Changed delivery region', 'Customer requested cancellation', '2024-04-01 15:00:00+06'),
(15, 15, 'paid', '2024-04-03 18:00:00+06', NULL, NULL, 2, 'Split payment expected', 'ORD-2024-0015', 'USD', 'Corporate reimbursement', 'Two successful payment attempts recorded', NULL),
(1, 1, 'returned', '2024-04-05 11:10:00+06', '2024-04-06 08:30:00+06', '2024-04-08 14:30:00+06', 4, 'Accessory reorder', 'ORD-2024-0016', 'USD', 'Deliver before noon', 'Potential return risk', NULL);

UPDATE order_items
SET tax_rate = 20.00,
    note = CASE order_item_id
        WHEN 1 THEN 'Flagship laptop'
        WHEN 4 THEN 'VIP discount applied'
        WHEN 6 THEN 'Low-cost surprise items'
        WHEN 9 THEN 'Legacy accessory sale'
        WHEN 11 THEN 'Out-of-stock follow-up required'
        ELSE NULL
    END;

INSERT INTO order_items (
    order_id, product_id, variant_id, quantity, unit_price, line_discount, tax_rate, note
) VALUES
(9, 10, 12, 1, 320.00, 0.00, 20.00, 'Primary monitor'),
(9, 15, 20, 1, 79.90, 7.99, 20.00, 'Accessory add-on'),
(10, 17, 23, 1, 320.00, 0.00, 20.00, 'Chair replacement'),
(10, 14, 19, 3, 15.00, 0.00, 20.00, 'Office notebooks'),
(11, 18, 24, 1, 129.90, 0.00, 20.00, 'Portable storage'),
(11, 3, 4, 1, 25.50, 0.00, 20.00, 'Mouse add-on'),
(12, 13, 17, 2, 15.00, 0.00, 20.00, 'Cable order awaiting payment'),
(13, 12, 15, 1, 320.00, 32.00, 20.00, 'Discounted desk'),
(13, 11, 14, 2, 199.00, 0.00, 20.00, 'Dual-monitor setup'),
(14, 6, 8, 1, 45.00, 0.00, 20.00, 'Cancelled lamp order'),
(15, 2, 3, 1, 1299.00, 50.00, 20.00, 'Executive laptop'),
(15, 10, 12, 1, 320.00, 0.00, 20.00, 'Second monitor'),
(16, 15, 20, 1, 79.90, 7.99, 20.00, 'Returned hub'),
(16, 3, 5, 2, 25.50, 0.00, 20.00, 'Extra mice'),
(16, 14, 19, 1, 15.00, 0.00, 20.00, 'Notebook');
UPDATE payments
SET provider_reference = CASE payment_id
        WHEN 1 THEN 'pay_0001_card'
        WHEN 2 THEN 'pay_0002_bank'
        WHEN 3 THEN 'pay_0003_card'
        WHEN 4 THEN 'pay_0004_wallet'
        WHEN 5 THEN 'pay_0005_card'
        WHEN 6 THEN 'pay_0006_cash'
        WHEN 7 THEN 'pay_0008_card'
    END,
    fee_amount = CASE payment_id
        WHEN 1 THEN 12.90
        WHEN 2 THEN 0.00
        WHEN 3 THEN 19.90
        WHEN 4 THEN 0.00
        WHEN 5 THEN 1.50
        WHEN 6 THEN 0.00
        WHEN 7 THEN 4.40
    END,
    captured_at = CASE payment_id
        WHEN 1 THEN TIMESTAMPTZ '2024-02-03 10:21:00+06'
        WHEN 3 THEN TIMESTAMPTZ '2024-03-02 09:21:00+06'
        WHEN 5 THEN TIMESTAMPTZ '2024-03-12 11:21:00+06'
        WHEN 6 THEN TIMESTAMPTZ '2024-03-18 14:10:00+06'
        WHEN 7 THEN TIMESTAMPTZ '2024-03-21 09:06:00+06'
        ELSE NULL
    END,
    payment_metadata = CASE payment_id
        WHEN 1 THEN '{"processor":"stripe","installments":1}'::jsonb
        WHEN 2 THEN '{"processor":"manual-bank","installments":1}'::jsonb
        WHEN 3 THEN '{"processor":"stripe","installments":1}'::jsonb
        WHEN 4 THEN '{"processor":"wallet","installments":1}'::jsonb
        WHEN 5 THEN '{"processor":"stripe","installments":1}'::jsonb
        WHEN 6 THEN '{"processor":"cash","installments":1}'::jsonb
        WHEN 7 THEN '{"processor":"stripe","installments":1}'::jsonb
    END;

INSERT INTO payments (
    order_id, payment_method, amount, paid_at, payment_status,
    provider_reference, fee_amount, captured_at, payment_metadata
) VALUES
(9, 'bank_transfer', 391.91, '2024-03-22 12:00:00+06', 'pending', 'pay_0009_bank', 0.00, NULL, '{"processor":"manual-bank","attempt":1}'::jsonb),
(10, 'card', 365.00, '2024-03-23 08:10:00+06', 'captured', 'pay_0010_card', 6.20, '2024-03-23 08:11:00+06', '{"processor":"stripe","attempt":1}'::jsonb),
(11, 'card', 155.40, NULL, 'failed', 'pay_0011_card_fail', 0.00, NULL, '{"processor":"stripe","attempt":1,"reason":"3ds_failed"}'::jsonb),
(11, 'wallet', 155.40, '2024-03-24 14:20:00+06', 'captured', 'pay_0011_wallet', 0.00, '2024-03-24 14:20:00+06', '{"processor":"wallet","attempt":2}'::jsonb),
(13, 'bank_transfer', 686.00, '2024-03-27 17:10:00+06', 'captured', 'pay_0013_bank', 0.00, '2024-03-27 17:11:00+06', '{"processor":"manual-bank","attempt":1}'::jsonb),
(14, 'wallet', 45.00, NULL, 'cancelled', 'pay_0014_wallet', 0.00, NULL, '{"processor":"wallet","attempt":1}'::jsonb),
(15, 'card', 800.00, '2024-04-03 18:05:00+06', 'captured', 'pay_0015_card_part1', 10.00, '2024-04-03 18:06:00+06', '{"processor":"stripe","attempt":1,"split":1}'::jsonb),
(15, 'bank_transfer', 769.00, '2024-04-04 09:20:00+06', 'captured', 'pay_0015_bank_part2', 0.00, '2024-04-04 09:25:00+06', '{"processor":"manual-bank","attempt":2,"split":2}'::jsonb),
(16, 'card', 138.89, '2024-04-05 11:15:00+06', 'partially_refunded', 'pay_0016_card', 2.40, '2024-04-05 11:16:00+06', '{"processor":"stripe","attempt":1}'::jsonb);

UPDATE returns
SET refund_amount = CASE return_id
        WHEN 1 THEN 60.00
        WHEN 2 THEN 25.50
    END,
    resolution_note = CASE return_id
        WHEN 1 THEN 'Refund issued after warehouse inspection'
        WHEN 2 THEN 'Awaiting item pickup'
    END;

INSERT INTO returns (
    order_item_id, requested_at, processed_at, return_status, reason, refund_amount, resolution_note
) VALUES
(26, '2024-04-10 09:00:00+06', '2024-04-12 16:30:00+06', 'approved', 'Hub overheats during use', 71.91, 'Partial refund after accessories return'),
(16, '2024-03-30 12:00:00+06', '2024-04-01 10:00:00+06', 'approved', 'Chair color mismatch', 320.00, 'Full refund approved');

UPDATE inventory_events
SET warehouse_code = CASE event_id
        WHEN 1 THEN 'OMS-A'
        WHEN 2 THEN 'OMS-A'
        WHEN 3 THEN 'OMS-A'
        WHEN 4 THEN 'OMS-B'
        WHEN 5 THEN 'OMS-A'
        WHEN 6 THEN 'OMS-B'
        WHEN 7 THEN 'OMS-B'
        WHEN 8 THEN 'OMS-C'
        WHEN 9 THEN 'OMS-C'
    END,
    metadata = CASE event_id
        WHEN 1 THEN '{"source":"initial_load"}'::jsonb
        WHEN 2 THEN '{"order_id":1}'::jsonb
        WHEN 3 THEN '{"order_id":7}'::jsonb
        WHEN 4 THEN '{"purchase_order":"PO-2024-0021"}'::jsonb
        WHEN 5 THEN '{"order_id":3}'::jsonb
        WHEN 6 THEN '{"order_id":1}'::jsonb
        WHEN 7 THEN '{"order_id":8}'::jsonb
        WHEN 8 THEN '{"audit_batch":"AUD-2024-03-10"}'::jsonb
        WHEN 9 THEN '{"order_id":6}'::jsonb
    END;

INSERT INTO inventory_events (
    variant_id, event_type, quantity_change, created_at, actor, warehouse_code, metadata
) VALUES
(12, 'restock', 20, '2024-03-18 08:00:00+06', 'buyer', 'OMS-MON', '{"purchase_order":"PO-2024-0301"}'::jsonb),
(12, 'sale', -1, '2024-03-22 10:20:00+06', 'order:9', 'OMS-MON', '{"order_id":9}'::jsonb),
(14, 'restock', 30, '2024-03-10 09:00:00+06', 'buyer', 'OMS-MON', '{"purchase_order":"PO-2024-0302"}'::jsonb),
(15, 'restock', 8, '2024-03-15 11:00:00+06', 'buyer', 'OMS-DSK', '{"purchase_order":"PO-2024-0303"}'::jsonb),
(15, 'sale', -1, '2024-03-27 16:45:00+06', 'order:13', 'OMS-DSK', '{"order_id":13}'::jsonb),
(19, 'sale', -3, '2024-03-23 08:00:00+06', 'order:10', 'OMS-STA', '{"order_id":10}'::jsonb),
(20, 'sale', -1, '2024-03-22 10:20:00+06', 'order:9', 'OMS-ACC', '{"order_id":9}'::jsonb),
(23, 'sale', -1, '2024-03-23 08:00:00+06', 'order:10', 'OMS-OFF', '{"order_id":10}'::jsonb),
(24, 'sale', -1, '2024-03-24 14:10:00+06', 'order:11', 'OMS-ACC', '{"order_id":11}'::jsonb),
(25, 'restock', 12, '2024-03-12 09:00:00+06', 'buyer', 'OMS-ACC', '{"purchase_order":"PO-2024-0304"}'::jsonb),
(25, 'sale', -1, '2024-04-03 18:00:00+06', 'order:15', 'OMS-ACC', '{"order_id":15}'::jsonb),
(20, 'return', 1, '2024-04-12 16:35:00+06', 'return:3', 'OMS-ACC', '{"return_id":3}'::jsonb);

INSERT INTO suppliers (supplier_name, country_code, contact_email, is_active, metadata) VALUES
('Northern Components', 'RU', 'sales@northern-components.example', TRUE, '{"segment":"electronics","lead_region":"siberia"}'::jsonb),
('Steppe Office Goods', 'KZ', 'b2b@steppe-office.example', TRUE, '{"segment":"office","lead_region":"central-asia"}'::jsonb),
('Baltic Screens', 'LV', 'export@baltic-screens.example', TRUE, '{"segment":"monitors","currency":"EUR"}'::jsonb),
('Portify Legacy Supply', 'CN', 'legacy@portify-supply.example', FALSE, '{"segment":"clearance","legacy":true}'::jsonb),
('Flex Workspace Partners', 'RU', 'hello@flex-workspace.example', TRUE, '{"segment":"workspace"}'::jsonb);

INSERT INTO product_suppliers (product_id, supplier_id, supplier_sku, last_cost, supply_priority, lead_time_days) VALUES
(1, 1, 'NC-LAP13-16-512', 640.00, 1, 12),
(2, 1, 'NC-LAP15-32-1TB', 980.00, 1, 14),
(3, 1, 'NC-MSE-WLS', 12.00, 1, 8),
(5, 2, 'SOG-KBD-RU', 41.50, 1, 7),
(7, 5, 'FWP-ERGO-STD', 210.00, 1, 18),
(8, 4, 'PLS-DOCK-OLD', 25.00, 1, 30),
(10, 3, 'BS-VM27-75', 205.00, 1, 16),
(11, 3, 'BS-VM24-60', 132.00, 1, 12),
(12, 5, 'FWP-DESK-MINI', 190.00, 1, 20),
(14, 2, 'SOG-NOTE-A5', 3.20, 1, 5),
(15, 1, 'NC-HUB-MINI', 38.00, 1, 10),
(17, 5, 'FWP-CHAIR-LITE', 180.00, 1, 22),
(18, 1, 'NC-SSD-CAP-1TB', 82.00, 1, 11),
(18, 3, 'BS-SSD-CAP-1TB', 85.00, 2, 17);
INSERT INTO product_reviews (
    product_id, user_id, review_rating, review_title, review_body, created_at, is_verified_purchase, helpful_votes
) VALUES
(1, 1, 5.00, 'Excellent compact laptop', 'Battery life is strong and Linux setup was painless.', '2024-02-10 12:00:00+06', TRUE, 12),
(2, 4, 4.80, 'Powerful machine', 'Great performance but gets warm under sustained load.', '2024-03-07 18:00:00+06', TRUE, 9),
(3, 2, 4.00, 'Solid office mouse', 'No major issues, sensor is stable.', '2024-03-01 09:00:00+06', FALSE, 3),
(4, 6, 3.10, 'Decent but average', 'Works, but the click feel is inconsistent.', '2024-03-22 11:00:00+06', TRUE, 2),
(7, 2, 4.70, 'Comfortable chair', 'Better lumbar support than expected.', '2024-03-24 14:00:00+06', TRUE, 5),
(10, 9, 4.60, 'Balanced monitor', 'Good colors for spreadsheets and coding.', '2024-03-26 10:00:00+06', TRUE, 4),
(10, 15, 4.40, 'Great for dual setup', 'Stand is decent, bezels are slim.', '2024-04-01 20:00:00+06', TRUE, 6),
(11, 11, 4.20, 'Good budget option', 'Nothing fancy but reliable.', '2024-03-29 09:15:00+06', TRUE, 1),
(12, 11, 4.70, 'Compact desk', 'Perfect for a small workspace.', '2024-04-02 13:00:00+06', TRUE, 7),
(14, 10, 4.90, 'Surprisingly good notebook', 'Paper quality is better than expected.', '2024-03-28 16:00:00+06', FALSE, 2),
(15, 1, 4.20, 'Useful hub', 'Good selection of ports, cable could be longer.', '2024-04-07 11:00:00+06', TRUE, 5),
(16, 13, 3.60, 'Looks nice', 'Warm light is pleasant but base scratches easily.', '2024-04-03 19:00:00+06', TRUE, 2),
(17, 10, 4.10, 'Value chair', 'Good for short sessions, average armrests.', '2024-03-30 17:30:00+06', TRUE, 1),
(18, 15, 5.00, 'Fast external SSD', 'Copy speeds are excellent.', '2024-04-05 21:00:00+06', TRUE, 8);

INSERT INTO price_history (product_id, valid_from, price, change_reason) VALUES
(1, '2023-09-01 00:00:00+06', 949.00, 'Launch price'),
(1, '2024-01-15 00:00:00+06', 899.00, 'Seasonal reduction'),
(2, '2024-01-15 00:00:00+06', 1349.00, 'Launch price'),
(2, '2024-03-01 00:00:00+06', 1299.00, 'Competitive adjustment'),
(3, '2023-03-10 00:00:00+06', 29.90, 'Launch price'),
(3, '2024-02-01 00:00:00+06', 25.50, 'Promo alignment'),
(7, '2023-11-20 00:00:00+06', 350.00, 'Launch price'),
(7, '2024-02-10 00:00:00+06', 320.00, 'Quarterly campaign'),
(10, '2024-02-12 00:00:00+06', 349.00, 'Launch price'),
(10, '2024-03-20 00:00:00+06', 320.00, 'Monitor week promo'),
(12, '2024-02-25 00:00:00+06', 340.00, 'Launch price'),
(12, '2024-03-20 00:00:00+06', 320.00, 'Workspace bundle pricing'),
(14, '2024-02-10 00:00:00+06', 18.00, 'Launch price'),
(14, '2024-03-01 00:00:00+06', 15.00, 'Stationery campaign'),
(18, '2024-03-05 00:00:00+06', 129.90, 'Launch price');

INSERT INTO order_status_history (order_id, order_status, changed_at, changed_by, note) VALUES
(1, 'new', '2024-02-03 10:15:00+06', 'system', 'Order created'),
(1, 'paid', '2024-02-03 10:20:00+06', 'payment:1', 'Payment received'),
(1, 'shipped', '2024-02-04 12:00:00+06', 'warehouse', 'Packed and handed to courier'),
(1, 'delivered', '2024-02-07 18:00:00+06', 'courier', 'Delivered to customer'),
(2, 'new', '2024-02-15 16:40:00+06', 'system', 'Order created'),
(2, 'paid', '2024-02-15 17:00:00+06', 'payment:2', 'Bank transfer pending confirmation'),
(3, 'new', '2024-03-02 09:10:00+06', 'system', 'Order created'),
(3, 'paid', '2024-03-02 09:20:00+06', 'payment:3', 'Payment captured'),
(3, 'shipped', '2024-03-03 08:30:00+06', 'warehouse', 'Shipped via standard courier'),
(3, 'delivered', '2024-03-05 15:20:00+06', 'courier', 'Delivered'),
(4, 'new', '2024-03-08 20:05:00+06', 'system', 'Order created'),
(4, 'cancelled', '2024-03-08 21:00:00+06', 'support', 'Customer changed mind'),
(5, 'new', '2024-03-12 11:11:00+06', 'system', 'Order created'),
(5, 'paid', '2024-03-12 11:20:00+06', 'payment:5', 'Card captured'),
(6, 'new', '2024-03-18 13:45:00+06', 'system', 'Order created'),
(6, 'paid', '2024-03-18 14:10:00+06', 'payment:6', 'Cash on delivery confirmed'),
(6, 'shipped', '2024-03-19 10:00:00+06', 'warehouse', 'Shipped'),
(6, 'delivered', '2024-03-21 17:10:00+06', 'courier', 'Delivered'),
(7, 'new', '2024-03-20 19:30:00+06', 'system', 'Order created'),
(8, 'new', '2024-03-21 09:00:00+06', 'system', 'Order created'),
(8, 'paid', '2024-03-21 09:05:00+06', 'payment:7', 'Payment captured'),
(8, 'shipped', '2024-03-22 09:00:00+06', 'warehouse', 'Shipped, delivery tracking delayed'),
(9, 'new', '2024-03-22 10:20:00+06', 'system', 'Order created'),
(9, 'processing', '2024-03-22 12:00:00+06', 'payment:8', 'Payment pending'),
(10, 'new', '2024-03-23 08:00:00+06', 'system', 'Order created'),
(10, 'paid', '2024-03-23 08:10:00+06', 'payment:9', 'Payment captured'),
(10, 'shipped', '2024-03-23 17:00:00+06', 'warehouse', 'Shipped same day'),
(10, 'delivered', '2024-03-25 11:30:00+06', 'courier', 'Delivered'),
(11, 'new', '2024-03-24 14:10:00+06', 'system', 'Order created'),
(11, 'paid', '2024-03-24 14:20:00+06', 'payment:11', 'Wallet captured after failed card attempt'),
(12, 'new', '2024-03-25 09:00:00+06', 'system', 'Awaiting address confirmation'),
(13, 'new', '2024-03-27 16:45:00+06', 'system', 'Order created'),
(13, 'paid', '2024-03-27 17:10:00+06', 'payment:12', 'Bank transfer received'),
(13, 'shipped', '2024-03-28 09:00:00+06', 'warehouse', 'Cross-border paperwork attached'),
(13, 'delivered', '2024-03-31 18:15:00+06', 'courier', 'Delivered'),
(14, 'new', '2024-04-01 13:20:00+06', 'system', 'Order created'),
(14, 'cancelled', '2024-04-01 15:00:00+06', 'support', 'Cancelled on customer request'),
(15, 'new', '2024-04-03 18:00:00+06', 'system', 'Order created'),
(15, 'paid', '2024-04-04 09:25:00+06', 'payment:15', 'Second split payment captured'),
(16, 'new', '2024-04-05 11:10:00+06', 'system', 'Order created'),
(16, 'paid', '2024-04-05 11:15:00+06', 'payment:16', 'Payment captured'),
(16, 'shipped', '2024-04-06 08:30:00+06', 'warehouse', 'Shipped'),
(16, 'delivered', '2024-04-08 14:30:00+06', 'courier', 'Delivered'),
(16, 'returned', '2024-04-12 16:30:00+06', 'returns', 'Partial return approved');

INSERT INTO wishlist_items (user_id, product_id, added_at, note, priority) VALUES
(1, 10, '2024-03-18 10:00:00+06', 'Potential second monitor', 2),
(1, 18, '2024-03-25 09:00:00+06', 'Portable drive for travel', 3),
(2, 12, '2024-03-21 08:30:00+06', 'Desk for home office', 1),
(4, 17, '2024-03-29 12:00:00+06', 'Guest room chair', 4),
(6, 15, '2024-03-28 14:00:00+06', 'Need more ports', 2),
(8, 11, '2024-03-30 16:15:00+06', 'Budget monitor option', 1),
(9, 2, '2024-03-20 11:45:00+06', 'Maybe upgrade later', 5),
(11, 10, '2024-03-26 18:00:00+06', 'Dual setup candidate', 1),
(13, 16, '2024-03-22 10:40:00+06', 'Warm light for bedroom', 3),
(15, 18, '2024-04-02 19:20:00+06', 'Backup SSD for travel', 2);

ALTER TABLE users
    ALTER COLUMN first_name SET NOT NULL,
    ALTER COLUMN last_name SET NOT NULL;

ALTER TABLE categories
    ALTER COLUMN slug SET NOT NULL;

ALTER TABLE orders
    ALTER COLUMN order_number SET NOT NULL;

INSERT INTO addresses (
    user_id, city, region, country_code, postal_code, is_primary, created_at,
    recipient_name, address_line_1, address_line_2, delivery_notes
)
SELECT
    12, 'Omsk', 'Omsk Oblast', 'RU', '644043', FALSE, '2024-03-29 10:00:00+06',
    'Павел Белов', 'Gagarina 11', NULL, 'Temporary pickup point'
WHERE NOT EXISTS (
    SELECT 1
    FROM addresses
    WHERE user_id = 12
      AND address_line_1 = 'Gagarina 11'
);

INSERT INTO addresses (
    user_id, city, region, country_code, postal_code, is_primary, created_at,
    recipient_name, address_line_1, address_line_2, delivery_notes
)
SELECT
    12, 'Tyumen', 'Tyumen Oblast', 'RU', '625003', FALSE, '2024-03-29 10:00:00+06',
    'Павел Белов', 'Respubliki 101', NULL, 'Temporary project office'
WHERE NOT EXISTS (
    SELECT 1
    FROM addresses
    WHERE user_id = 12
      AND address_line_1 = 'Respubliki 101'
);

INSERT INTO price_history (product_id, valid_from, price, change_reason)
SELECT
    10, '2024-03-20 00:00:00+06', 315.00, 'Late same-day correction'
WHERE NOT EXISTS (
    SELECT 1
    FROM price_history
    WHERE product_id = 10
      AND valid_from = TIMESTAMPTZ '2024-03-20 00:00:00+06'
      AND price = 315.00
);

INSERT INTO product_reviews (
    product_id, user_id, review_rating, review_title, review_body, created_at, is_verified_purchase, helpful_votes
)
SELECT
    12, 9, 4.50, 'Desk after one week', 'Stable desk, cable routing could be better.', '2024-04-02 13:00:00+06', TRUE, 3
WHERE NOT EXISTS (
    SELECT 1
    FROM product_reviews
    WHERE product_id = 12
      AND user_id = 9
      AND created_at = TIMESTAMPTZ '2024-04-02 13:00:00+06'
);
