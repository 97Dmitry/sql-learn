-- Адресное расширение датасета под контроль различающей мощности.
--
-- Принцип: каждая строка здесь существует ради конкретной проверки, а не ради
-- объема. Датасет обязан оставаться обозримым — ученик должен уметь проверить
-- ожидаемый результат глазами, поэтому строк добавляется мало, но каждая
-- закрывает измеренную дыру. Назначение указано в комментарии к блоку и
-- продублировано в db/README.md.
--
-- Примеры модуля 01 зависят от правок products, users и новой версии цены
-- в price_history. При изменении сверять лекции, scripts/check-lecture-figures.sql,
-- разминку и локальные критерии тренажёра. Адреса остаются прежними.
--
-- Покрытие проверяется scripts/check-dataset-coverage.sql.

SET search_path TO academy, public;

-- ---------------------------------------------------------------------------
-- Справочники без связей: антисоединение со стороны "родителя".
-- Без них RIGHT JOIN и LEFT JOIN ... IS NULL со стороны справочника не имеют
-- ни одного демонстрационного случая.
-- ---------------------------------------------------------------------------
INSERT INTO suppliers (supplier_name, country_code, contact_email, is_active, metadata) VALUES
('Tundra Parts Union',   'RU', 'sales@tundra-parts.example', true,  '{"segment": "components", "onboarding": true}'),
('Harbor Legacy Trade',  'CN', NULL,                         false, '{"legacy": true, "segment": "clearance"}'),
('Aurora Supply Studio', 'KZ', 'hello@aurora-supply.example', true, '{"segment": "lighting", "onboarding": true}');

INSERT INTO categories (category_name, parent_category_id, is_active, slug, sort_order) VALUES
('Seasonal',  NULL, true,  'seasonal',  60),
('Bundles',      1, false, 'bundles',   35);

INSERT INTO discounts (discount_name, percent_off, fixed_amount, starts_at, ends_at, is_active, discount_code, min_order_amount, combinable) VALUES
('Summer Preview', 20.00, NULL,  TIMESTAMPTZ '2024-05-01 00:00:00+06', TIMESTAMPTZ '2024-06-01 00:00:00+06', true,  'SUMMER20', 200.00, true),
('Staff Discount',  NULL, 25.00, TIMESTAMPTZ '2024-01-01 00:00:00+06', NULL,                                 false, NULL,       NULL,   false),
-- Единственная процентная скидка среди несовместимых: без нее группа
-- combinable = false состояла только из фиксированных сумм, то есть percent_off
-- был NULL во всей группе и размещение NULL не могло изменить победителя.
('Loyalty Boost',   12.00, NULL, TIMESTAMPTZ '2024-03-01 00:00:00+06', NULL,                                 true,  'LOYAL12',  50.00,  false);

-- ---------------------------------------------------------------------------
-- Многие-ко-многим и правило приоритета supply_priority.
-- Было: ровно один товар с двумя поставщиками, то есть и размножение строк при
-- соединении, и направление сортировки по supply_priority проверялись одним
-- случаем. В итоговом наборе у пяти товаров от двух до четырёх каналов.
-- ---------------------------------------------------------------------------
INSERT INTO product_suppliers (product_id, supplier_id, supplier_sku, last_cost, supply_priority, lead_time_days) VALUES
(1,  3, 'BS-LAP13-ALT',    655.00, 2, 9),
(7,  2, 'SOG-ERGO-ALT',    198.00, 2, 25),
(7,  6, 'TPU-ERGO-BULK',   205.00, 3, 6),
(10, 1, 'NC-VM27-ALT',     212.00, 2, 8),
(12, 3, 'BS-DESK-MINI',    185.00, 2, 26);

-- ---------------------------------------------------------------------------
-- Варианты товара: правило приоритета is_default и NULL в ключе группировки.
-- Дополнительно один товар получает два варианта с равным остатком — ничья,
-- которую разрывает только уникальный ключ.
-- ---------------------------------------------------------------------------
INSERT INTO product_variants (product_id, variant_code, color, size_label, stock_qty, is_default, barcode, stock_reserved, metadata) VALUES
(5,  'ACC-210-WHT', 'white', 'full', 25, false, '4600000000251', 1, '{}'),
(7,  'OFF-400-BLK', 'black', NULL,    8, false, '4600000000252', 0, '{}'),
(11, 'MON-610-SLV', NULL,    '24-inch', 4, false, '4600000000253', 0, '{"note": "silver batch, color not registered"}'),
(16, 'LMP-740-GRY', NULL,    NULL,    31, false, '4600000000254', 2, '{}');

-- ---------------------------------------------------------------------------
-- Заказы под внешние соединения.
--   17: без адреса доставки и без единого платежа — LEFT JOIN дает NULL с двух сторон;
--   18: доставлен, но адрес не указан — вторая группа NULL в shipping_address_id;
--   19: оформлен, оплачен частично, используется для смешанного paid_at.
-- ---------------------------------------------------------------------------
INSERT INTO orders (user_id, shipping_address_id, order_status, created_at, shipped_at, delivered_at, discount_id, notes, order_number, currency_code, customer_note, internal_note, cancelled_at) VALUES
(2,  NULL, 'new',       TIMESTAMPTZ '2024-04-08 11:00:00+06', NULL, NULL, NULL, NULL, 'ORD-2024-0017', 'USD', 'Pickup from store, no delivery', NULL, NULL),
(4,  NULL, 'delivered', TIMESTAMPTZ '2024-04-09 09:30:00+06', TIMESTAMPTZ '2024-04-10 07:00:00+06', TIMESTAMPTZ '2024-04-12 13:40:00+06', 3, NULL, 'ORD-2024-0018', 'USD', NULL, 'Address provided by phone', NULL),
(13, 13,   'paid',      TIMESTAMPTZ '2024-04-11 05:15:00+06', NULL, NULL, 5, NULL, 'ORD-2024-0019', 'USD', NULL, NULL, NULL);

-- ---------------------------------------------------------------------------
-- Строки заказа без варианта: order_items.variant_id объявлен nullable, но до
-- сих пор был заполнен везде, поэтому LEFT JOIN к product_variants никогда не
-- давал NULL-расширения — единственный сценарий, ради которого колонка nullable.
-- ---------------------------------------------------------------------------
INSERT INTO order_items (order_id, product_id, variant_id, quantity, unit_price, line_discount, tax_rate, note) VALUES
(17, 6,  NULL, 1, 45.00,  0.00,  20.00, 'Variant not chosen at checkout'),
(17, 14, NULL, 2, 15.00,  0.00,  20.00, NULL),
(18, 12, 15,   1, 320.00, 32.00, 20.00, NULL),
(18, 3,  NULL, 1, 25.50,  0.00,  20.00, 'Legacy import without variant'),
(19, 18, 25,   2, 129.90, 0.00,  20.00, NULL);

-- ---------------------------------------------------------------------------
-- Платежи: вторая группа со смешанным paid_at внутри одного заказа.
-- Ловушка "DESC по nullable-колонке отдает победу строке без значения" держалась
-- на единственном заказе 11.
-- ---------------------------------------------------------------------------
INSERT INTO payments (order_id, payment_method, amount, paid_at, payment_status, provider_reference, fee_amount, captured_at, payment_metadata) VALUES
(19, 'card',          160.00, NULL,                                  'failed',   'ref-19-a', 0.00, NULL, '{"attempt": 1}'),
(19, 'card',          160.00, TIMESTAMPTZ '2024-04-11 05:40:00+06', 'captured', 'ref-19-b', 3.20, TIMESTAMPTZ '2024-04-11 05:41:00+06', '{"attempt": 2}'),
(18, 'bank_transfer', 288.00, TIMESTAMPTZ '2024-04-09 12:00:00+06', 'captured', 'ref-18-a', 0.00, TIMESTAMPTZ '2024-04-09 12:05:00+06', '{}');

-- ---------------------------------------------------------------------------
-- История статусов: полная ничья по (order_id, changed_at).
-- Без нее задача "последний статус заказа" была детерминирована на этих данных
-- при любом запросе, и отсутствие tie-breaker не обнаруживалось.
-- ---------------------------------------------------------------------------
INSERT INTO order_status_history (order_id, order_status, changed_at, changed_by, note) VALUES
(8,  'delivered', TIMESTAMPTZ '2024-03-28 09:00:00+06', 'courier-api', 'Delivered, signature captured'),
(8,  'returned',  TIMESTAMPTZ '2024-03-28 09:00:00+06', 'support',     'Return opened the same minute'),
(17, 'new',       TIMESTAMPTZ '2024-04-08 11:00:00+06', 'system',      NULL),
(18, 'delivered', TIMESTAMPTZ '2024-04-12 13:40:00+06', 'courier-api', NULL),
(19, 'paid',      TIMESTAMPTZ '2024-04-11 05:41:00+06', 'system',      NULL);

-- ---------------------------------------------------------------------------
-- Отзывы: признак is_verified_purchase не различал ни одной группы, поэтому
-- правило приоритета "подтвержденная покупка важнее" проверить было негде.
-- Плюс вторая полная ничья по (product_id, created_at).
-- ---------------------------------------------------------------------------
INSERT INTO product_reviews (product_id, user_id, review_rating, review_title, review_body, created_at, is_verified_purchase, helpful_votes) VALUES
(1,  4,  3.40, 'Overheats under load', 'Fan noise is noticeable after an hour.', TIMESTAMPTZ '2024-03-15 18:00:00+06', false, 11),
(10, 2,  4.60, 'Second opinion',       'Same panel, bought elsewhere.',          TIMESTAMPTZ '2024-04-01 20:00:00+06', false, 6),
(18, 9,  5.00, 'Matches the claims',   NULL,                                     TIMESTAMPTZ '2024-04-05 21:00:00+06', true,  8),
(7,  13, 4.70, 'Good chair, slow ship', NULL,                                    TIMESTAMPTZ '2024-03-24 14:00:00+06', false, 5);

-- ---------------------------------------------------------------------------
-- Возвраты: вторая необработанная заявка, чтобы группа с NULL в processed_at
-- не состояла из одной строки.
-- ---------------------------------------------------------------------------
INSERT INTO returns (order_item_id, requested_at, processed_at, return_status, reason, refund_amount, resolution_note) VALUES
(27, TIMESTAMPTZ '2024-04-14 09:00:00+06', NULL, 'requested', 'Changed mind', 51.00, NULL),
(22, TIMESTAMPTZ '2024-04-02 10:00:00+06', TIMESTAMPTZ '2024-04-04 08:00:00+06', 'rejected', 'Outside return window', NULL, 'Rejected after review'),
-- Одобрен, но еще не обработан: делает группу approved смешанной по processed_at.
-- Без этой строки каждый статус возврата был либо целиком обработан, либо целиком
-- не обработан, и размещение NULL внутри группы ни на что не влияло.
(21, TIMESTAMPTZ '2024-04-13 08:00:00+06', NULL, 'approved', 'Wrong desk size', 288.00, 'Approved, refund not sent yet');

-- ---------------------------------------------------------------------------
-- Складские события: warehouse_code объявлен nullable, но был заполнен везде,
-- поэтому NULL как отдельная группа ключа не встречался нигде в датасете.
-- ---------------------------------------------------------------------------
INSERT INTO inventory_events (variant_id, event_type, quantity_change, created_at, actor, warehouse_code, metadata) VALUES
(26, 'restock',    25, TIMESTAMPTZ '2024-04-06 09:00:00+06', 'buyer',  NULL,      '{"source": "manual entry"}'),
(27, 'adjustment', -2, TIMESTAMPTZ '2024-04-07 10:00:00+06', 'audit',  NULL,      '{"reason": "damaged"}'),
(28, 'restock',     4, TIMESTAMPTZ '2024-04-08 08:00:00+06', 'buyer',  'OMS-MON', '{}'),
(8,  'sale',       -1, TIMESTAMPTZ '2024-04-08 11:00:00+06', 'order:17', 'OMS-C', '{}'),
-- Полная ничья по (variant_id, created_at): списание и корректировка одной
-- секундой. Без нее задача "последнее событие варианта" была детерминирована на
-- этих данных при любом запросе, и отсутствие tie-breaker не обнаруживалось.
(3,  'sale',       -1, TIMESTAMPTZ '2024-04-09 14:20:00+06', 'order:18', 'OMS-A', '{}'),
(3,  'adjustment', -1, TIMESTAMPTZ '2024-04-09 14:20:00+06', 'audit',    'OMS-A', '{"reason": "recount"}');

-- ---------------------------------------------------------------------------
-- Wishlist: ничья по priority внутри одного пользователя.
-- ---------------------------------------------------------------------------
INSERT INTO wishlist_items (user_id, product_id, added_at, note, priority) VALUES
(1,  11, TIMESTAMPTZ '2024-04-05 10:00:00+06', 'Budget second screen', 2),
(15, 12, TIMESTAMPTZ '2024-04-06 11:30:00+06', NULL,                   2);

-- ---------------------------------------------------------------------------
-- Модуль 02 (типы данных и выражения): контрастные случаи.
--
-- Замер перед открытием модуля показал, что ряд базовых сценариев не имел в
-- датасете ни одного примера, то есть тему нельзя было бы показать на данных:
-- пустые массивы, текст с хвостовыми пробелами, второй NULL в числовой колонке
-- и второй случай нижнего/верхнего регистра.
--
-- Пустой jsonb отдельно закрывать не потребовалось: варианты и платежи выше
-- вставлены с metadata = '{}'.
--
-- В этом блоке сохраняем количество товаров и меняем только теги и себестоимость.
-- ---------------------------------------------------------------------------

-- Пустой массив против непустого: без контраста cardinality(), ANY и @>
-- показывать не на чем. Снят с продажи — теги вычищены; карточка-дубль их не получала.
UPDATE products SET search_tags = '{}' WHERE product_id IN (4, 8);

-- Второй NULL в числовой колонке: одного (product_id = 9) мало для нормы,
-- а COALESCE, NULLIF и строгость арифметики разбираются именно на нем.
UPDATE products SET cost_price = NULL WHERE product_id = 8;

-- Второй случай регистра: до сих пор был единственный (rita.kozlova@EXAMPLE.COM),
-- то есть lower(), ILIKE и collation опирались на одну строку.
UPDATE suppliers SET contact_email = 'Sales@Tundra-Parts.Example' WHERE supplier_name = 'Tundra Parts Union';

-- Текст с хвостовыми пробелами: ловушка char(n) против text при сравнении.
-- Значения имитируют грязный импорт из внешнего каталога поставщика.
-- Остатки выбраны заведомо ниже трех максимальных, чтобы не сдвигать выдачи,
-- построенные на top-N по stock_qty.
INSERT INTO product_variants (product_id, variant_code, color, size_label, stock_qty, is_default, barcode, stock_reserved, metadata) VALUES
(2,  'LAP-110-SLV', 'silver ', '15-inch ', 6, false, '4600000000255', 0, '{"import": "supplier-feed", "trimmed": false}'),
(13, 'CAB-710-GRY', 'gray',    '2m ',      9, false, '4600000000256', 1, '{"import": "supplier-feed", "trimmed": false}');

-- 01.01: по две строки на каждом пороге. У двух Orbit Mouse сохраняем
-- совпадение имени и цены. Старые цены продажи в order_items не меняются.
UPDATE products SET price = 20.00 WHERE product_id IN (3, 4);
UPDATE products SET price = 80.00 WHERE product_id IN (6, 16);
UPDATE users SET loyalty_points = 50 WHERE user_id IN (2, 9);

-- Архивные 4 и 13 проходят только по низкой цене, 8 и 11 — только по рейтингу.
-- Игнорирование архива в любой ветви OR меняет состав результата.
UPDATE products SET rating = 4.50 WHERE product_id = 8;
UPDATE products SET rating = 4.55 WHERE product_id = 11;
UPDATE products
SET is_archived = true, status = 'archived', discontinued_at = TIMESTAMPTZ '2024-04-25 12:00+00'
WHERE product_id IN (4, 11, 13);

-- 01.02: у товаров 1 и 10 наивысший приоритет делят три канала. Есть
-- неизвестный срок; меньший срок не всегда у меньшего supplier_id.
INSERT INTO product_suppliers (product_id, supplier_id, supplier_sku, last_cost, supply_priority, lead_time_days) VALUES
(1,  2, 'ALT-LAP13-A', 635.00, 1,  8),
(1,  6, 'ALT-LAP13-B', 642.00, 1, NULL),
(10, 2, 'ALT-VM27-A',  204.00, 1, 21),
(10, 6, 'ALT-VM27-B',  208.00, 1, NULL);

-- Два товара без варианта по умолчанию: у 2 больший остаток в поздней
-- записи, у 11 — в ранней. Вторая известная величина при неизвестном цвете.
UPDATE product_variants SET is_default = false WHERE variant_id IN (3, 14);
UPDATE product_variants SET color = NULL WHERE variant_id = 13;

-- Пропуск первого приоритета тоже должен менять результат: у 15 и 18
-- больше запас другого варианта, в корне и под 1 первой шла бы неактивная
-- категория, если учитывать только sort_order.
UPDATE product_variants SET stock_qty = 21 WHERE variant_id = 21;
UPDATE product_variants SET stock_qty = 30 WHERE variant_id = 25;
UPDATE categories SET sort_order = 5 WHERE category_id = 6;
UPDATE categories SET sort_order = 15 WHERE category_id = 11;

-- 01.02: обе группы скидок и два статуса возврата содержат смесь известных
-- и неизвестных значений. У requested по-прежнему нет обработанных возвратов.
UPDATE discounts SET combinable = true WHERE discount_code = 'WELCOME5';
INSERT INTO returns (order_item_id, requested_at, processed_at, return_status, reason, resolution_note) VALUES
(2, TIMESTAMPTZ '2024-03-15 12:00+00', NULL, 'rejected', 'Outside return window', 'Decision timestamp missing from import');

-- 02.01: обе стороны порога округления до десятых, включая точную середину.
INSERT INTO discounts (discount_name, percent_off, starts_at, discount_code, combinable) VALUES
('Partner Preview', 8.24, TIMESTAMPTZ '2024-04-01 00:00+00', 'PARTNER824', true),
('Partner Renew',   8.25, TIMESTAMPTZ '2024-04-01 00:00+00', 'PARTNER825', true);

-- 05.03 и 05.06: у 1 и 2 часть списка встретилась в нескольких позициях;
-- у 5 и 10 весь список встретился ровно по одному разу. Учитываются
-- позиции любого заказа, включая отменённый, без проверки момента добавления.
INSERT INTO wishlist_items (user_id, product_id, added_at, note, priority) VALUES
(1,   3, TIMESTAMPTZ '2024-01-20 10:00+00', 'Spare mouse', 2),
(2,   7, TIMESTAMPTZ '2024-02-01 12:00+00', NULL,          3),
(5,   9, TIMESTAMPTZ '2024-03-01 12:00+00', NULL,          2),
(10, 17, TIMESTAMPTZ '2024-03-15 11:00+00', 'Home office', 1);

-- 07.07: у обоих вариантов есть пауза, два соседних дня UTC и несколько
-- событий в одном из них. У 8, как и у 3, два разных последних события.
INSERT INTO inventory_events (variant_id, event_type, quantity_change, created_at, actor, warehouse_code) VALUES
(3, 'restock',     3, TIMESTAMPTZ '2024-04-08 11:20+00', 'buyer', 'OMS-A'),
(8, 'restock',     5, TIMESTAMPTZ '2024-04-09 06:00+00', 'buyer', 'OMS-C'),
(8, 'adjustment', -1, TIMESTAMPTZ '2024-04-09 06:00+00', 'audit', 'OMS-C');

-- 11.05: слова и фраза через границу заголовка и текста (4, 11);
-- отрицание в другом поле (2, 12); равные оценки у границы первой тройки.
UPDATE product_reviews
SET review_title = 'Mouse feels solid', review_body = 'Office use is fine, but clicks feel inconsistent.'
WHERE review_id = 4;
UPDATE product_reviews
SET review_title = 'Mouse connection is solid', review_body = 'Office peripherals work well, but the cable is short.'
WHERE review_id = 11;
UPDATE product_reviews
SET review_title = 'Great performance', review_body = 'Powerful machine but gets warm under sustained load.'
WHERE review_id = 2;
UPDATE product_reviews SET review_title = 'Great lamp' WHERE review_id = 12;
UPDATE product_reviews SET review_body = 'Great screen, slim bezels and a decent stand.' WHERE review_id = 7;

-- 01.02 и 03.04: в один момент поступили две цены. У товара 10 поздняя
-- корректировка ниже первой цены, у 12 выше: MIN и MAX не заменят порядок версий.
INSERT INTO price_history (product_id, valid_from, price, change_reason)
VALUES (12, TIMESTAMPTZ '2024-03-19 18:00+00', 325.00, 'Bundle price correction');

-- 03.02: в заказе 12 заменяем позицию на равную по цене. У товаров 13 и 16
-- есть варианты, но нет позиций заказов: две независимые проверки отсутствия.
UPDATE order_items
SET product_id = 14, variant_id = 19, note = 'Stationery order awaiting payment'
WHERE order_item_id = 20;

-- 01.01, 02.05 и 12.04: начало и конец марта в Омске, Алматы и UTC.
-- 20–22: уже март на востоке, ещё февраль в UTC. 23: начало марта UTC.
-- 24–25: последняя микросекунда марта в Омске; 26–28: переход в апрель
-- в двух зонах; 29: начало апреля UTC. Повторяющиеся моменты требуют
-- дополнительного ключа сортировки. 30–31: точно на отсечке 15.08.
-- 05.05 и 07.07: у покупателей 13 и 8 ровно по одному заказу до и после
-- одновременной пары. Ничья проходит по границе первых и последних двух
-- заказов клиента, а до 1 апреля оба претендуют на последнее место по времени.
INSERT INTO orders (user_id, shipping_address_id, order_status, created_at, order_number, currency_code) VALUES
( 1,  1, 'new',        TIMESTAMPTZ '2024-02-29 18:00+00',           'ORD-2024-0020', 'USD'),
( 2,  3, 'new',        TIMESTAMPTZ '2024-02-29 19:00+00',           'ORD-2024-0021', 'USD'),
( 4,  5, 'paid',       TIMESTAMPTZ '2024-02-29 19:00+00',           'ORD-2024-0022', 'USD'),
( 1,  1, 'paid',       TIMESTAMPTZ '2024-03-01 00:00+00',           'ORD-2024-0023', 'EUR'),
(13, 13, 'paid',       TIMESTAMPTZ '2024-03-31 17:59:59.999999+00', 'ORD-2024-0024', 'USD'),
(13, 13, 'paid',       TIMESTAMPTZ '2024-03-31 17:59:59.999999+00', 'ORD-2024-0025', 'USD'),
(15, 15, 'paid',       TIMESTAMPTZ '2024-03-31 18:00+00',           'ORD-2024-0026', 'USD'),
( 8,  8, 'paid',       TIMESTAMPTZ '2024-03-31 19:00+00',           'ORD-2024-0027', 'USD'),
( 8,  8, 'paid',       TIMESTAMPTZ '2024-03-31 19:00+00',           'ORD-2024-0028', 'USD'),
( 2,  3, 'paid',       TIMESTAMPTZ '2024-04-01 00:00+00',           'ORD-2024-0029', 'EUR'),
(14, 14, 'new',        TIMESTAMPTZ '2024-04-11 00:00+00',           'ORD-2024-0030', 'USD'),
( 8,  8, 'processing', TIMESTAMPTZ '2024-04-11 00:00+00',           'ORD-2024-0031', 'USD');

-- 03.03: у 20, 21 и 30 нет обеих дочерних ветвей, у 23 и 29 нет
-- позиций при нескольких списаниях. У 7, 12 и 17 есть только позиции.
INSERT INTO order_items (order_id, product_id, variant_id, quantity, unit_price, tax_rate) VALUES
(22,  5,  7, 1,  79.90, 20.00),
(24,  3,  4, 1,  25.50, 20.00),
(25,  3,  4, 2,  25.50, 20.00),
(26, 10, 12, 1, 320.00, 20.00),
(27, 11, 14, 1, 199.00, 20.00),
(28, 15, 20, 1,  79.90, 20.00),
(31,  5,  7, 1,  79.90, 20.00);

-- 04.01 и 15.08: у 22 и 28 момент списания потерян. В марте и апреле
-- есть USD и EUR; способы card и bank_transfer общие для обеих валют.
-- 04.04: у 23–25 и 29 две реальные оплаты одной суммы с разными ссылками.
-- 07.06: без фильтра валюты обе позиции первой страницы займут 23 и 29.
-- 06.05: у 24–25 списание внутри периода, заказ до; у 26–27 заказ внутри,
-- списание на правой границе или позже.
INSERT INTO payments (order_id, payment_method, amount, paid_at, payment_status, provider_reference, fee_amount, captured_at) VALUES
(22, 'card',           79.90, TIMESTAMPTZ '2024-02-29 19:04+00', 'captured', 'pay_0022_card',  1.20, NULL),
(23, 'card',          825.00, TIMESTAMPTZ '2024-03-01 00:01+00', 'captured', 'pay_0023_eu1',  12.38, TIMESTAMPTZ '2024-03-01 00:05+00'),
(23, 'card',          825.00, TIMESTAMPTZ '2024-03-01 23:55+00', 'captured', 'pay_0023_eu2',  12.38, TIMESTAMPTZ '2024-03-02 00:00+00'),
(24, 'card',           12.75, TIMESTAMPTZ '2024-03-31 18:00+00', 'captured', 'pay_0024_card1', 0.19, TIMESTAMPTZ '2024-03-31 18:00+00'),
(25, 'card',           25.50, TIMESTAMPTZ '2024-03-31 18:02+00', 'captured', 'pay_0025_card1', 0.38, TIMESTAMPTZ '2024-03-31 18:05+00'),
(26, 'bank_transfer', 320.00, TIMESTAMPTZ '2024-04-01 08:00+00', 'captured', 'pay_0026_bank',  1.60, TIMESTAMPTZ '2024-04-10 18:00+00'),
(27, 'bank_transfer', 199.00, TIMESTAMPTZ '2024-04-01 09:00+00', 'captured', 'pay_0027_bank',  1.00, TIMESTAMPTZ '2024-04-11 00:00+00'),
(28, 'card',           79.90, TIMESTAMPTZ '2024-03-31 19:02+00', 'captured', 'pay_0028_card',  1.20, NULL),
(29, 'bank_transfer', 800.00, TIMESTAMPTZ '2024-04-01 00:01+00', 'captured', 'pay_0029_eu1',   4.00, TIMESTAMPTZ '2024-04-01 00:05+00'),
(29, 'bank_transfer', 800.00, TIMESTAMPTZ '2024-04-01 23:55+00', 'captured', 'pay_0029_eu2',   4.00, TIMESTAMPTZ '2024-04-02 00:00+00'),
(31, 'wallet',         79.90, TIMESTAMPTZ '2024-04-11 00:03+00', 'captured', 'pay_0031_wallet', 0.80, TIMESTAMPTZ '2024-04-11 00:05+00'),
(24, 'card',           12.75, TIMESTAMPTZ '2024-03-31 18:01+00', 'captured', 'pay_0024_card2', 0.19, TIMESTAMPTZ '2024-03-31 18:02+00'),
(25, 'card',           25.50, TIMESTAMPTZ '2024-03-31 18:06+00', 'captured', 'pay_0025_card2', 0.38, TIMESTAMPTZ '2024-03-31 18:07+00');

-- 07.07: у 23 и 29 ровно 24 часа между событиями. 15.08: два разных
-- последних статуса в один момент у 31 (вторая такая группа после 8).
-- В новом импорте 20 и 21 нет ни одной записи журнала.
INSERT INTO order_status_history (order_id, order_status, changed_at, changed_by, note) VALUES
(22, 'paid',       TIMESTAMPTZ '2024-02-29 19:06+00', 'import',      'Capture timestamp unavailable'),
(23, 'new',        TIMESTAMPTZ '2024-03-01 00:00+00', 'system',      'Order created'),
(23, 'paid',       TIMESTAMPTZ '2024-03-02 00:00+00', 'payment:22',  'Second payment captured'),
(24, 'paid',       TIMESTAMPTZ '2024-03-31 18:02+00', 'payment:31',  'Second payment captured'),
(25, 'paid',       TIMESTAMPTZ '2024-03-31 18:07+00', 'payment:32',  'Second payment captured'),
(26, 'paid',       TIMESTAMPTZ '2024-04-10 18:00+00', 'payment:25',  'Transfer settled'),
(27, 'paid',       TIMESTAMPTZ '2024-04-11 00:00+00', 'payment:26',  'Transfer settled'),
(28, 'paid',       TIMESTAMPTZ '2024-03-31 19:04+00', 'import',      'Capture timestamp unavailable'),
(29, 'new',        TIMESTAMPTZ '2024-04-01 00:00+00', 'system',      'Order created'),
(29, 'paid',       TIMESTAMPTZ '2024-04-02 00:00+00', 'payment:29',  'Second transfer settled'),
(30, 'new',        TIMESTAMPTZ '2024-04-11 00:00+00', 'system',      'Order created'),
(31, 'new',        TIMESTAMPTZ '2024-04-11 00:00+00', 'system',      'Order created'),
(31, 'paid',       TIMESTAMPTZ '2024-04-11 00:05+00', 'payment:30',  'Payment captured'),
(31, 'processing', TIMESTAMPTZ '2024-04-11 00:05+00', 'warehouse',   'Released for picking');
