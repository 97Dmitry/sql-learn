-- Пустые связи, пропуски и границы интервалов.
SET search_path = academy, pg_catalog;
DELETE FROM returns;
DELETE FROM payments WHERE order_id % 2 = 1;
DELETE FROM order_items WHERE order_id % 2 = 0;
DELETE FROM order_status_history WHERE order_id % 3 = 0;
DELETE FROM wishlist_items WHERE user_id % 2 = 1;
DELETE FROM product_reviews WHERE product_id % 2 = 1;
DELETE FROM price_history WHERE product_id % 2 = 1;
DELETE FROM product_suppliers WHERE product_id % 2 = 0;
DELETE FROM inventory_events WHERE variant_id % 2 = 0;
UPDATE users SET is_active = NOT is_active, birth_date=NULL, phone=NULL, loyalty_points=0, last_login_at=NULL WHERE user_id % 2 = 1;
UPDATE addresses SET region=NULL, postal_code=NULL, is_primary=false WHERE user_id % 2 = 0;
UPDATE categories SET is_active=false, parent_category_id=NULL WHERE category_id % 2 = 0;
UPDATE products SET rating=NULL,price=60,cost_price=NULL,is_archived=false WHERE product_id IN (1,2,3,4);
UPDATE products SET price=59.99 WHERE product_id IN (5,6);
UPDATE product_variants SET stock_qty=0,stock_reserved=0 WHERE variant_id % 2 = 1;
UPDATE suppliers SET is_active=false WHERE supplier_id % 2 = 1;
UPDATE discounts SET ends_at=NULL, is_active=false WHERE discount_id % 2 = 0;
UPDATE orders SET discount_id=NULL,shipping_address_id=NULL WHERE order_id % 2 = 1;
UPDATE orders SET created_at='2024-04-01 00:00+00',currency_code='EUR'
WHERE order_id IN (24,25,26);
INSERT INTO users(full_name,first_name,last_name,email,registered_at,preferred_timezone)
VALUES ('Иван Ли','Иван','Ли','new@example.org','2024-11-03 01:15-05','America/New_York');

UPDATE products SET attributes='{"wireless":null,"ports":["usb-c",["hdmi"]]}',
  product_name='Desk Mini' WHERE product_id=1;
UPDATE product_variants SET size_label='M  ', color='red' WHERE variant_id=1;
UPDATE price_history SET price=0 WHERE product_id=10;
UPDATE discounts SET percent_off=98 WHERE percent_off IS NOT NULL AND discount_id=1;
UPDATE orders SET delivered_at=delivered_at + interval '30 days'
WHERE order_id=2 AND delivered_at IS NOT NULL;
UPDATE orders SET created_at='2024-02-29 19:00+00' WHERE order_id=30;
