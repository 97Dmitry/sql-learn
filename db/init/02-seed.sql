SET search_path TO academy, public;

INSERT INTO users (email, full_name, birth_date, registered_at, is_active, loyalty_points, profile)
VALUES ('anna.ivanova@example.com', 'Анна Иванова', '1994-03-12', '2024-01-10 09:12:00+06', TRUE, 120, '{
  "segment": "gold",
  "preferred_language": "ru",
  "marketing_opt_in": true
}'),
       ('sergey.petrov@example.com', 'Сергей Петров', '1988-07-02', '2024-01-12 14:40:00+06', TRUE, 35, '{
         "segment": "silver",
         "preferred_language": "ru"
       }'),
       ('maria.sokolova@example.com', 'Мария Соколова', '1997-11-21', '2024-02-01 18:05:00+06', FALSE, 0, '{
         "segment": "new",
         "preferred_language": "en"
       }'),
       ('dmitry.orlov@example.com', 'Дмитрий Орлов', '1991-09-15', '2024-02-14 10:00:00+06', TRUE, 210, '{
         "segment": "platinum",
         "preferred_language": "ru",
         "vip": true
       }'),
       ('elena.kim@example.com', 'Елена Ким', '1999-04-28', '2024-02-20 08:25:00+06', TRUE, 18, '{
         "segment": "new",
         "preferred_language": "ru"
       }'),
       ('ivan.morozov@example.com', 'Иван Морозов', NULL, '2024-03-03 12:30:00+06', TRUE, 90, '{
         "segment": "silver",
         "preferred_language": "ru"
       }'),
       ('olga.smирнова@example.com', 'Ольга Смирнова', '1993-12-09', '2024-03-05 16:45:00+06', FALSE, 12, '{
         "segment": "bronze",
         "preferred_language": "ru"
       }'),
       ('nikita.volkov@example.com', 'Никита Волков', '2001-06-17', '2024-03-07 11:11:00+06', TRUE, 0, '{
         "segment": "student",
         "preferred_language": "ru"
       }');

INSERT INTO addresses (user_id, city, region, country_code, postal_code, is_primary, created_at)
VALUES (1, 'Omsk', 'Omsk Oblast', 'RU', '644000', TRUE, '2024-01-10 09:20:00+06'),
       (1, 'Tyumen', 'Tyumen Oblast', 'RU', '625000', FALSE, '2024-02-10 09:20:00+06'),
       (2, 'Novosibirsk', 'Novosibirsk Oblast', 'RU', '630000', TRUE, '2024-01-13 08:00:00+06'),
       (3, 'Moscow', 'Moscow', 'RU', NULL, TRUE, '2024-02-02 09:00:00+06'),
       (4, 'Omsk', 'Omsk Oblast', 'RU', '644020', TRUE, '2024-02-14 10:10:00+06'),
       (5, 'Almaty', NULL, 'KZ', '050000', TRUE, '2024-02-20 09:00:00+06'),
       (6, 'Tomsk', 'Tomsk Oblast', 'RU', '634000', TRUE, '2024-03-03 13:00:00+06'),
       (8, 'Omsk', 'Omsk Oblast', 'RU', '644099', TRUE, '2024-03-07 12:00:00+06');

INSERT INTO categories (category_name, parent_category_id, is_active)
VALUES ('Electronics', NULL, TRUE),
       ('Laptops', 1, TRUE),
       ('Accessories', 1, TRUE),
       ('Home', NULL, TRUE),
       ('Office', NULL, TRUE),
       ('Clearance', NULL, FALSE);

INSERT INTO products (category_id, sku, product_name, price, rating, released_on, is_archived, attributes)
VALUES (2, 'LAP-100', 'Aster 13', 899.00, 4.70, '2023-09-01', FALSE, '{
  "brand": "Aster",
  "ram_gb": 16,
  "storage_gb": 512
}'),
       (2, 'LAP-110', 'Aster 15 Pro', 1299.00, 4.90, '2024-01-15', FALSE, '{
         "brand": "Aster",
         "ram_gb": 32,
         "storage_gb": 1024
       }'),
       (3, 'ACC-200', 'Orbit Mouse', 25.50, 4.10, '2023-03-10', FALSE, '{
         "brand": "Orbit",
         "wireless": true
       }'),
       (3, 'ACC-201', 'Orbit Mouse', 25.50, NULL, '2023-03-11', FALSE, '{
         "brand": "Orbit",
         "wireless": false
       }'),
       (3, 'ACC-210', 'Nebula Keyboard', 79.90, 4.40, '2022-10-05', FALSE, '{
         "brand": "Nebula",
         "layout": "RU"
       }'),
       (4, 'HOM-300', 'Desk Lamp', 45.00, 3.80, '2021-06-18', FALSE, '{
         "brand": "Luma",
         "energy_class": "A"
       }'),
       (5, 'OFF-400', 'Ergo Chair', 320.00, 4.60, '2023-11-20', FALSE, '{
         "brand": "SitRight",
         "max_weight_kg": 120
       }'),
       (6, 'CLR-500', 'Old Dock Station', 60.00, 2.90, '2020-02-01', TRUE, '{
         "brand": "Portify",
         "ports": [
           "usb-c",
           "hdmi"
         ]
       }'),
       (NULL, 'MISC-900', 'Mystery Box', 15.00, NULL, NULL, FALSE, '{
         "surprise": true
       }');

INSERT INTO product_variants (product_id, variant_code, color, size_label, stock_qty, is_default)
VALUES (1, 'LAP-100-SLV', 'silver', '13-inch', 12, TRUE),
       (1, 'LAP-100-BLK', 'black', '13-inch', 0, FALSE),
       (2, 'LAP-110-GRY', 'gray', '15-inch', 5, TRUE),
       (3, 'ACC-200-WHT', 'white', NULL, 100, TRUE),
       (3, 'ACC-200-BLK', 'black', NULL, 85, FALSE),
       (4, 'ACC-201-BLU', 'blue', NULL, 40, TRUE),
       (5, 'ACC-210-BLK', 'black', 'full', 25, TRUE),
       (6, 'HOM-300-WHT', 'white', NULL, 60, TRUE),
       (7, 'OFF-400-GRY', 'gray', NULL, 8, TRUE),
       (8, 'CLR-500-BLK', 'black', NULL, 2, TRUE),
       (9, 'MISC-900-STD', NULL, NULL, 999, TRUE);

INSERT INTO discounts (discount_name, percent_off, fixed_amount, starts_at, ends_at, is_active)
VALUES ('Winter Sale', 10.00, NULL, '2024-01-01 00:00:00+06', '2024-02-01 00:00:00+06', FALSE),
       ('VIP Cashback', NULL, 50.00, '2024-02-01 00:00:00+06', NULL, TRUE),
       ('Spring Promo', 15.00, NULL, '2024-03-01 00:00:00+06', '2024-04-01 00:00:00+06', TRUE);

INSERT INTO orders (user_id, shipping_address_id, order_status, created_at, shipped_at, delivered_at, discount_id,
                    notes)
VALUES (1, 1, 'delivered', '2024-02-03 10:15:00+06', '2024-02-04 12:00:00+06', '2024-02-07 18:00:00+06', 1,
        'Deliver after 18:00'),
       (2, 3, 'paid', '2024-02-15 16:40:00+06', NULL, NULL, NULL, NULL),
       (4, 5, 'delivered', '2024-03-02 09:10:00+06', '2024-03-03 08:30:00+06', '2024-03-05 15:20:00+06', 2,
        'VIP customer'),
       (5, 6, 'cancelled', '2024-03-08 20:05:00+06', NULL, NULL, NULL, 'Customer changed mind'),
       (1, 2, 'paid', '2024-03-12 11:11:00+06', NULL, NULL, 3, NULL),
       (6, 7, 'delivered', '2024-03-18 13:45:00+06', '2024-03-19 10:00:00+06', '2024-03-21 17:10:00+06', NULL, NULL),
       (8, 8, 'new', '2024-03-20 19:30:00+06', NULL, NULL, NULL, 'First order'),
       (2, 3, 'delivered', '2024-03-21 09:00:00+06', '2024-03-22 09:00:00+06', NULL, 3, 'Address check required');

INSERT INTO order_items (order_id, product_id, variant_id, quantity, unit_price, line_discount)
VALUES (1, 1, 1, 1, 899.00, 89.90),
       (1, 3, 4, 2, 25.50, 0.00),
       (2, 7, 9, 1, 320.00, 0.00),
       (3, 2, 3, 1, 1299.00, 50.00),
       (3, 5, 7, 1, 79.90, 0.00),
       (4, 9, 11, 3, 15.00, 0.00),
       (5, 6, 8, 2, 45.00, 13.50),
       (5, 3, 5, 1, 25.50, 0.00),
       (6, 8, 10, 1, 60.00, 0.00),
       (6, 4, 6, 2, 25.50, 5.00),
       (7, 1, 2, 1, 899.00, 0.00),
       (8, 7, 9, 1, 320.00, 48.00),
       (8, 3, 4, 1, 25.50, 0.00);

INSERT INTO payments (order_id, payment_method, amount, paid_at, payment_status)
VALUES (1, 'card', 860.10, '2024-02-03 10:20:00+06', 'captured'),
       (2, 'bank_transfer', 320.00, '2024-02-15 17:00:00+06', 'pending'),
       (3, 'card', 1328.90, '2024-03-02 09:20:00+06', 'captured'),
       (4, 'wallet', 45.00, NULL, 'cancelled'),
       (5, 'card', 102.00, '2024-03-12 11:20:00+06', 'captured'),
       (6, 'cash', 106.00, '2024-03-18 14:10:00+06', 'captured'),
       (8, 'card', 297.50, '2024-03-21 09:05:00+06', 'captured');

INSERT INTO returns (order_item_id, requested_at, processed_at, return_status, reason)
VALUES (9, '2024-03-25 12:00:00+06', '2024-03-27 15:00:00+06', 'approved', 'Damaged connector'),
       (10, '2024-03-26 09:00:00+06', NULL, 'requested', 'Wrong color');

INSERT INTO inventory_events (variant_id, event_type, quantity_change, created_at, actor)
VALUES (1, 'restock', 20, '2024-01-01 09:00:00+06', 'system'),
       (1, 'sale', -1, '2024-02-03 10:15:00+06', 'order:1'),
       (2, 'sale', -1, '2024-03-20 19:30:00+06', 'order:7'),
       (3, 'restock', 10, '2024-02-20 09:00:00+06', 'buyer'),
       (3, 'sale', -1, '2024-03-02 09:10:00+06', 'order:3'),
       (4, 'sale', -2, '2024-02-03 10:15:00+06', 'order:1'),
       (4, 'sale', -1, '2024-03-21 09:00:00+06', 'order:8'),
       (8, 'adjustment', 5, '2024-03-10 10:00:00+06', 'audit'),
       (10, 'sale', -1, '2024-03-18 13:45:00+06', 'order:6');

