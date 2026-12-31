-- Дополнительные строки с одинаковыми значениями и разными ключами.
SET search_path = academy, pg_catalog;
INSERT INTO users (full_name,first_name,last_name,email,registered_at,loyalty_points,tags,profile,preferred_timezone)
VALUES ('Анна Ли','Анна','Ли','lee_1@example.org','2024-02-29 18:00+00',100,ARRAY['vip','vip'], '{"city":null}', 'Asia/Omsk'),
       ('Анна Ли','Анна','Ли','lee%2@example.org','2024-03-10 07:00+00',0,'{}','{}','America/New_York');
INSERT INTO addresses (user_id,city,country_code,is_primary,created_at)
VALUES (1,'Омск','RU',false,'2024-04-01 00:00+00');
INSERT INTO categories (category_name,slug,parent_category_id) VALUES ('Кабели','cables-test',1);
INSERT INTO products (product_name,sku,price,rating,created_at,category_id,search_tags)
VALUES ('Dock_Pro','DOCK-TEST',60,NULL,'2024-03-01 00:00+00',1,ARRAY['usb','usb']),
       ('Dock_Pro','DOCK-TEST-2',60,4.50,'2024-03-31 18:00+00',NULL,'{}');
INSERT INTO product_variants(product_id,variant_code,stock_qty) VALUES (1,'SAMPLE-RED',0);
INSERT INTO discounts(discount_name,discount_code,percent_off,starts_at) VALUES ('Весна','SAMPLE',0,'2024-03-01 00:00+00');
INSERT INTO orders (user_id,order_number,order_status,created_at,currency_code)
VALUES (1,'CASE-1','paid','2024-03-31 18:00+00','USD'),
       (1,'CASE-2','paid','2024-03-31 18:00+00','EUR');
INSERT INTO order_items(order_id,product_id,quantity,unit_price)
SELECT order_id,1,1,60 FROM orders CROSS JOIN generate_series(1,2) WHERE order_number='CASE-1';
INSERT INTO payments(order_id,payment_method,amount,paid_at,payment_status,captured_at)
SELECT order_id,'card',60,created_at,'captured',created_at FROM orders CROSS JOIN generate_series(1,2) WHERE order_number='CASE-1';
INSERT INTO returns(order_item_id,requested_at,return_status,refund_amount)
SELECT order_item_id,'2024-04-01 00:00+00','requested',NULL FROM order_items JOIN orders USING(order_id) WHERE order_number='CASE-1';
INSERT INTO order_status_history(order_id,order_status,changed_at,changed_by)
SELECT order_id,order_status,created_at,'system' FROM orders WHERE order_number IN ('CASE-1','CASE-2');
INSERT INTO inventory_events(variant_id,event_type,quantity_change,created_at,actor) VALUES (1,'sale',-1,'2024-04-01 00:00+00','system');
INSERT INTO suppliers(supplier_name,country_code) VALUES ('New Parts','RU');
INSERT INTO product_suppliers(product_id,supplier_id,supplier_sku)
SELECT 1,supplier_id,'T-01' FROM suppliers WHERE supplier_name='New Parts';
INSERT INTO product_reviews(product_id,user_id,review_rating,created_at) VALUES (1,1,0,'2024-04-01 00:00+00');
INSERT INTO price_history(product_id,valid_from,price,change_reason) VALUES (1,'2024-03-31 18:00+00',60,'revision');
INSERT INTO wishlist_items(user_id,product_id,added_at)
SELECT user_id,1,'2024-03-31 18:00+00' FROM users WHERE email='lee_1@example.org';

UPDATE products SET attributes='{"wireless":true,"ports":["hdmi","usb-c","hdmi"]}',
  product_name='A Desk', released_on='2010-01-01' WHERE sku='DOCK-TEST';
UPDATE product_variants SET size_label='XL ', color='white' WHERE variant_code='SAMPLE-RED';
UPDATE discounts SET percent_off=99 WHERE discount_code='SAMPLE';
INSERT INTO orders (user_id,order_number,order_status,created_at,shipped_at,delivered_at)
VALUES (2,'CASE-3','delivered','2024-02-29 19:00+00','2024-04-04 00:01+00','2024-05-01 00:00+00'),
       (4,'CASE-4','reserved','2024-02-01 00:00+00',NULL,NULL);
INSERT INTO price_history(product_id,valid_from,price,change_reason)
VALUES (10,'2024-03-19 18:00+00',75,'revision');
INSERT INTO inventory_events(variant_id,event_type,quantity_change,created_at,actor)
VALUES (3,'sale',-1,'2024-04-02 00:00+00','system');
INSERT INTO order_status_history(order_id,order_status,changed_at,changed_by)
VALUES (8,'paid','2024-04-05 00:00+00','system');
