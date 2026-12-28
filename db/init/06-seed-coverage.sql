-- Адресное расширение датасета под контроль различающей мощности.
--
-- Принцип: каждая строка здесь существует ради конкретной проверки, а не ради
-- объема. Датасет обязан оставаться обозримым — ученик должен уметь проверить
-- ожидаемый результат глазами, поэтому строк добавляется мало, но каждая
-- закрывает измеренную дыру. Назначение указано в комментарии к блоку и
-- продублировано в db/README.md.
--
-- Жесткое ограничение: файл НЕ трогает products, addresses, users и price_history.
-- Числовые примеры лекций модуля 01 построены на них ("18 товаров", "7 городов",
-- "16 строк истории цен"), и их изменение потребовало бы ревизии всех выдач в
-- лекциях. Соответствие чисел проверяется scripts/check-lecture-figures.sql.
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
-- случаем. Стало четыре, включая случай с тремя каналами поставки.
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
-- Правки идут UPDATE'ами по колонкам, не задействованным в числовых примерах
-- лекций (attributes, search_tags, cost_price свободны; product_name, price,
-- rating, category_id — нет), поэтому количество строк не меняется.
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
(2,  'LAP-110-SLV', 'silver ', '15-inch ', 3, false, '4600000000255', 0, '{"import": "supplier-feed", "trimmed": false}'),
(13, 'CAB-710-GRY', 'gray',    '2m ',      9, false, '4600000000256', 1, '{"import": "supplier-feed", "trimmed": false}');
