-- Контроль различающей мощности учебного датасета.
--
-- Зачем: правильный и неправильный запрос обязаны давать РАЗНЫЙ результат.
-- Если правило приоритета не различает ни одной группы данных, ошибка ученика
-- остается невидимой. Проверяем, что смена приоритета меняет выбранную строку.
--
-- Норма: минимум ДВЕ различающие группы на правило. Одна группа позволяет
-- проскочить случайно; две — уже система. Исключения перечислены явно с причиной.
--
-- Каждая метрика помечена модулем, теме которого она нужна. Это делает проверку
-- ВХОДНЫМ условием урока, а не выходным: перед подготовкой темы сюда добавляются
-- ее метрики, и урок не начинается, пока они не зеленые. Требования к стенду в
-- README модулей — проза, которая не проверяется и потому устаревает молча:
-- модуль 03 утверждал, что nullable order_items.variant_id покрывает LEFT JOIN,
-- хотя строк с NULL в колонке не было ни одной.
--
-- Запуск: scripts/check-course.sh          — все метрики
--         scripts/check-coverage.sh 03     — только метрики модуля 03

\set ON_ERROR_STOP on
SET search_path TO academy, public;

-- Без -v module=NN проверяются метрики всех модулей.
\if :{?module}
\else
  \set module all
\endif

-- Значение пробрасывается через GUC: psql не подставляет переменные внутри
-- dollar-quoted тела DO-блока.
SET coverage.module = :'module';

DO $$
DECLARE
    checks text[][] := ARRAY[
        -- 01.01–01.06: менять включённость каждого порога нужно независимо.
        ['01', 'обе границы цены 20 и 80 представлены в каталоге', '2',
         'SELECT least(count(*) FILTER (WHERE price=20), count(*) FILTER (WHERE price=80)) FROM products'],
        ['01', 'порог ровно 50 баллов', '2',
         'SELECT count(*) FROM users WHERE loyalty_points=50'],
        ['01', 'архив отсекает товары отдельно в каждой ветви условия цены и рейтинга', '2',
         'SELECT least(count(*) FILTER (WHERE price<30 AND (rating>=4.5) IS NOT TRUE),
                       count(*) FILTER (WHERE price>=30 AND rating>=4.5)) FROM products WHERE is_archived'],
        ['01', 'у нескольких заказов совпадает момент создания', '2',
         'SELECT count(*) FROM (SELECT created_at FROM orders GROUP BY 1 HAVING count(*)>1) t'],
        ['01', 'точное начало марта и начало следующего месяца UTC', '2',
         $q$SELECT count(DISTINCT created_at) FROM orders
             WHERE created_at IN ('2024-03-01 00:00+00','2024-04-01 00:00+00')$q$],

        -- Проекция: ошибки видны и при неизменном количестве строк.
        ['01', 'пропуск себестоимости и пропуск рейтинга меняют вычисляемые поля', '2',
         'SELECT least(count(*)-count(cost_price),count(*)-count(rating)) FROM products'],
        ['01', 'в подписи могут отсутствовать середина, конец или сразу два поля', '2',
         'SELECT least(count(*) FILTER (WHERE color IS NULL AND size_label IS NOT NULL),
                       count(*) FILTER (WHERE color IS NOT NULL AND size_label IS NULL),
                       count(*) FILTER (WHERE color IS NULL AND size_label IS NULL)) FROM product_variants'],
        ['01', 'резерв меняет остаток и вторичный порядок при равном количестве', '2',
         'SELECT count(*) FROM (SELECT stock_qty FROM product_variants GROUP BY 1
             HAVING count(DISTINCT stock_reserved)>1) t'],
        ['01', 'без учёта резерва ошибочно подтвердят отгрузку семи единиц', '2',
         'SELECT count(*) FROM product_variants WHERE stock_qty>=7 AND stock_qty-stock_reserved<7'],
        ['01', 'размер обязателен в обеих ветвях, а при их пересечении строка одна', '2',
         'SELECT least(count(*) FILTER (WHERE size_label IS NULL AND NOT is_default AND stock_reserved>0),
                       count(*) FILTER (WHERE size_label IS NULL AND stock_qty-stock_reserved>=20),
                       count(*) FILTER (WHERE size_label IS NOT NULL AND NOT is_default AND stock_reserved>0
                                         AND stock_qty-stock_reserved>=20)) FROM product_variants'],
        ['01', 'в каждой из двух ветвей CASE есть активные и неактивные пользователи', '2',
         'SELECT count(*) FROM (SELECT loyalty_points>=50 FROM users GROUP BY 1
             HAVING count(DISTINCT is_active)=2) t'],
        ['01', 'в обеих ветвях проверки рейтинга неизвестный результат меняет отрицание', '2',
         'SELECT least(count(*) FILTER (WHERE rating IS NULL),
                       count(*) FILTER (WHERE rating<4),count(*) FILTER (WHERE rating>=4)) FROM products'],
        ['01', 'два исхода AND и OR рядом с неизвестным условием', '2',
         'SELECT least(count(*) FILTER (WHERE stock_qty>=10),count(*) FILTER (WHERE stock_qty<10))
          FROM product_variants WHERE color IS NULL'],
        ['01', 'при неполных данных о себестоимости и рейтинге различимы ложь и неизвестность', '2',
         'SELECT least(count(*) FILTER (WHERE (cost_price>=15 AND rating>=4) IS FALSE),
                       count(*) FILTER (WHERE (cost_price>=15 AND rating>=4) IS UNKNOWN))
          FROM products WHERE cost_price IS NULL OR rating IS NULL'],
        ['01', 'среди платежей есть время без завершения и отсутствие времени', '2',
         $q$SELECT least(count(*) FILTER (WHERE payment_status='pending' AND paid_at IS NOT NULL),
                         count(*) FILTER (WHERE paid_at IS NULL)) FROM payments$q$],
        ['01', 'Lamp в конце названия и разные позиции Desk в названии', '2',
         $q$SELECT least(count(*) FILTER (WHERE product_name LIKE '%Lamp'),
                         count(DISTINCT product_name LIKE 'Desk%') FILTER (WHERE product_name LIKE '%Desk%'))
            FROM products$q$],
        ['01', 'концевой пробел у варианта меняет точный суффикс', '2',
         $q$SELECT count(*) FROM product_variants WHERE size_label LIKE '% '$q$],
        ['01', 'после очистки размера часть дюймовых вариантов исключает суффикс кода', '2',
         $q$SELECT least(count(*) FILTER (WHERE variant_code LIKE '%-BLK'),
                         count(*) FILTER (WHERE variant_code NOT LIKE '%-BLK'))
            FROM product_variants WHERE btrim(size_label) LIKE '%-inch'$q$],
        ['01', 'период со смещением +05 меняет состав марта с обеих сторон', '2',
         $q$SELECT least(count(*) FILTER (WHERE created_at>='2024-02-29 19:00+00' AND created_at<'2024-03-01 00:00+00'),
                         count(*) FILTER (WHERE created_at>='2024-03-31 19:00+00' AND created_at<'2024-04-01 00:00+00'))
            FROM orders$q$],
        ['01', 'заказы за микросекунду до 18:00 и точно в 19:00 UTC', '2',
         $q$SELECT least(count(*) FILTER (WHERE created_at='2024-03-31 17:59:59.999999+00'),
                         count(*) FILTER (WHERE created_at='2024-03-31 19:00+00')) FROM orders$q$],
        ['01', 'срок скидки может закончиться, длиться или не иметь верхней границы', '2',
         $q$SELECT least(count(*) FILTER (WHERE ends_at<='2024-04-01 00:00+00'),
                         count(*) FILTER (WHERE ends_at>'2024-04-01 00:00+00'),
                         count(*) FILTER (WHERE ends_at IS NULL)) FROM discounts$q$],
        ['01', 'начало срока в точности на правой границе марта и бессрочные сроки до левой', '2',
         $q$SELECT least(count(*) FILTER (WHERE starts_at='2024-04-01 00:00+00'),
                         count(*) FILTER (WHERE starts_at<'2024-03-01 00:00+00' AND ends_at IS NULL))
            FROM discounts$q$],
        ['01', 'у равных цен архивный флаг разделяет строки', '2',
         'SELECT count(*) FROM (SELECT price FROM products GROUP BY 1 HAVING count(DISTINCT is_archived)>1) t'],
        ['01', 'при равном рейтинге дополнительный ключ меняет порядок', '2',
         'SELECT count(*) FROM (SELECT rating FROM products GROUP BY 1 HAVING count(DISTINCT product_id)>1) t'],
        ['01', 'отзывы с одинаковой полезностью различаются признаком покупки', '2',
         'SELECT count(*) FROM (SELECT helpful_votes FROM product_reviews GROUP BY 1
             HAVING count(DISTINCT is_verified_purchase)=2) t'],
        ['01', 'при равном числе голосов приоритет подтверждённой покупки меняет порядок отзывов', '2',
         'SELECT count(*) FROM (SELECT helpful_votes FROM product_reviews GROUP BY helpful_votes
            HAVING max(review_id) FILTER (WHERE NOT is_verified_purchase)
                 > min(review_id) FILTER (WHERE is_verified_purchase)) t'],
        ['01', 'у двух срезов по популярности строка за границей делит место с последней', '2',
         'SELECT count(*) FROM (SELECT row_number() OVER w AS pos, helpful_votes,
                    lead(helpful_votes) OVER w AS following FROM product_reviews
                    WINDOW w AS (ORDER BY helpful_votes DESC,review_id)) t
            WHERE pos IN (4,7) AND helpful_votes=following'],
        ['01', 'в начале двух страниц заказов состав зависит от порядка при равном времени', '2',
         'SELECT count(*) FROM (SELECT row_number() OVER w AS pos, created_at,
                    lead(created_at) OVER w AS following FROM orders
                    WINDOW w AS (ORDER BY created_at,order_id)) t
            WHERE pos IN (4,18,21,30) AND created_at=following'],
        ['01', 'как минимум две дополнительные строки при ничьей за третье место по убыванию цены', '2',
         'SELECT count(*)-3 FROM (SELECT product_id FROM products WHERE NOT is_archived
              ORDER BY price DESC FETCH FIRST 3 ROWS WITH TIES) t'],
        ['01', 'цена на четвёртом и шестом местах по возрастанию требует сравнения дат', '2',
         'SELECT count(*) FROM (SELECT row_number() OVER w AS pos, price, released_on,
                    lead(price) OVER w AS following, lead(released_on) OVER w AS other_date
             FROM products WHERE NOT is_archived
             WINDOW w AS (ORDER BY price,released_on DESC NULLS LAST,product_id)) t
             WHERE pos IN (4,6) AND price=following AND released_on>other_date'],
        ['01', 'продолжение после цены 320 и ключа 10 включает равную цену и исключает архив', '2',
         'SELECT least(count(*) FILTER (WHERE NOT is_archived AND price=320 AND product_id>10),
                       count(*) FILTER (WHERE is_archived AND price<320)) FROM products'],
        ['01', 'у правых границ в отзывах равенство голосов с разным и одинаковым флагом покупки', '2',
         'SELECT count(*) FROM (SELECT row_number() OVER w AS pos, helpful_votes, is_verified_purchase,
                    lead(helpful_votes) OVER w AS following, lead(is_verified_purchase) OVER w AS other_flag
             FROM product_reviews WINDOW w AS (ORDER BY helpful_votes DESC,is_verified_purchase DESC,review_id)) t
             WHERE helpful_votes=following AND ((pos=4 AND is_verified_purchase=other_flag)
                                              OR (pos=7 AND is_verified_purchase<>other_flag))'],
        ['01', 'несколько групп неосновных вариантов конкурируют по свободному остатку после отбора цвета', '2',
         'SELECT count(*) FROM (SELECT product_id FROM product_variants WHERE color IS NOT NULL AND NOT is_default
             GROUP BY 1 HAVING count(DISTINCT stock_qty-stock_reserved)>1) t'],

        -- Правила приоритета: ключ обязан принимать оба значения внутри группы,
        -- иначе перепутанное направление ORDER BY не меняет ответ.
        ['01', 'приоритет is_default меняет выбор по наибольшему остатку', '2',
         'SELECT count(*) FROM (SELECT product_id FROM product_variants GROUP BY 1
             HAVING max(stock_qty) FILTER (WHERE is_default) < max(stock_qty) FILTER (WHERE NOT is_default)) t'],
        ['01', 'приоритет is_primary внутри пользователя', '2',
         'SELECT count(*) FROM (SELECT user_id FROM addresses GROUP BY 1 HAVING count(DISTINCT is_primary) > 1) t'],
        ['01', 'лучший приоритет поставки не всегда у быстрейшего канала', '2',
         'SELECT count(*) FROM (SELECT product_id FROM (
             SELECT product_id,lead_time_days,supply_priority,min(supply_priority) OVER (PARTITION BY product_id) AS best
             FROM product_suppliers) s GROUP BY 1
             HAVING min(lead_time_days) FILTER (WHERE supply_priority=best) > min(lead_time_days)) t'],
        ['01', 'приоритет is_active меняет выбор по наименьшему sort_order', '2',
         'SELECT count(*) FROM (SELECT parent_category_id FROM categories GROUP BY 1
             HAVING min(sort_order) FILTER (WHERE is_active) > min(sort_order) FILTER (WHERE NOT is_active)) t'],
        ['01', 'приоритет is_verified_purchase внутри товара', '2',
         'SELECT count(*) FROM (SELECT product_id FROM product_reviews GROUP BY 1 HAVING count(DISTINCT is_verified_purchase) > 1) t'],
        -- Второй ключ работает только среди претендентов на первое место.
        ['01', 'разные известные сроки при лучшем приоритете канала', '2',
         'SELECT count(*) FROM (SELECT product_id FROM product_suppliers s
             WHERE supply_priority=(SELECT min(supply_priority) FROM product_suppliers WHERE product_id=s.product_id)
             GROUP BY 1 HAVING count(DISTINCT lead_time_days)>1) t'],
        ['01', 'неизвестный и известный срок при лучшем приоритете канала', '2',
         'SELECT count(*) FROM (SELECT product_id FROM product_suppliers s
             WHERE supply_priority=(SELECT min(supply_priority) FROM product_suppliers WHERE product_id=s.product_id)
             GROUP BY 1 HAVING count(lead_time_days) BETWEEN 1 AND count(*)-1) t'],
        ['01', 'разные остатки при лучшем значении is_default', '2',
         'SELECT count(*) FROM (SELECT product_id FROM product_variants v
             WHERE is_default=(SELECT bool_or(is_default) FROM product_variants WHERE product_id=v.product_id)
             GROUP BY 1 HAVING count(DISTINCT stock_qty)>1) t'],
        ['01', 'разный sort_order у активных подкатегорий с одним родителем', '2',
         'SELECT count(*) FROM (SELECT parent_category_id FROM categories
             WHERE is_active GROUP BY 1 HAVING count(DISTINCT sort_order)>1) t'],

        -- Полные ничьи: без них отсутствие уникального tie-breaker не обнаруживается.
        ['01', 'разные цены в последний момент истории товара', '2',
         'SELECT count(*) FROM (SELECT product_id FROM price_history p
             WHERE valid_from=(SELECT max(valid_from) FROM price_history WHERE product_id=p.product_id)
             GROUP BY 1 HAVING count(DISTINCT price)>1) t'],
        ['01', 'ничьи за последнее событие варианта в inventory_events', '2',
         'SELECT count(*) FROM (SELECT variant_id FROM inventory_events e
             WHERE created_at=(SELECT max(created_at) FROM inventory_events WHERE variant_id=e.variant_id)
             GROUP BY 1 HAVING count(*)>1) t'],
        ['01', 'полные ничьи в product_reviews', '2',
         'SELECT count(*) FROM (SELECT product_id, created_at FROM product_reviews GROUP BY 1,2 HAVING count(*) > 1) t'],
        ['01', 'ничьи в разных заказах в order_status_history', '2',
         'SELECT count(DISTINCT order_id) FROM (SELECT order_id, changed_at FROM order_status_history GROUP BY 1,2 HAVING count(*) > 1) t'],

        -- NULL внутри группы: определяет победителя при DESC без NULLS LAST.
        ['01', 'группы со смешанным NULL в payments.paid_at', '2',
         'SELECT count(*) FROM (SELECT order_id FROM payments GROUP BY 1 HAVING count(*) > 1 AND count(*) FILTER (WHERE paid_at IS NOT NULL) BETWEEN 1 AND count(*) - 1) t'],
        ['01', 'группы со смешанным NULL в orders.delivered_at', '2',
         'SELECT count(*) FROM (SELECT user_id FROM orders GROUP BY 1 HAVING count(*) > 1 AND count(*) FILTER (WHERE delivered_at IS NOT NULL) BETWEEN 1 AND count(*) - 1) t'],
        ['01', 'группы со смешанным NULL в returns.processed_at', '2',
         'SELECT count(*) FROM (SELECT return_status FROM returns GROUP BY 1 HAVING count(*) > 1 AND count(processed_at) BETWEEN 1 AND count(*) - 1) t'],
        ['01', 'группы со смешанным NULL в discounts.percent_off', '2',
         'SELECT count(*) FROM (SELECT combinable FROM discounts GROUP BY 1 HAVING count(*) > 1 AND count(percent_off) BETWEEN 1 AND count(*) - 1) t'],
        ['01', 'NULL как отдельная группа ключа: product_variants.color', '2',
         'SELECT count(*) FROM product_variants WHERE color IS NULL'],
        ['01', 'NULL как отдельная группа ключа: inventory_events.warehouse_code', '2',
         'SELECT count(*) FROM inventory_events WHERE warehouse_code IS NULL'],

        -- Строгость выражения при NULL под DISTINCT (01.07, задача 20).
        -- Наивная конкатенация обнуляет всю метку, и все такие строки схлопываются
        -- в одну. Чтобы потеря была видна, строк без примечания нужно несколько,
        -- и они обязаны различаться статусом: иначе схлопывание в одну строку
        -- не отличить от корректного ответа.
        ['01', 'строки без примечания в order_status_history различаются статусом', '2',
         'SELECT count(DISTINCT order_status) FROM order_status_history WHERE note IS NULL'],
        ['01', 'у тех же статусов есть и записи с примечанием (иначе метка не спорна)', '2',
         'SELECT count(*) FROM (SELECT order_status FROM order_status_history GROUP BY 1 HAVING count(*) > count(note) AND count(note) > 0) t'],

        -- Правило приоритета «больший quantity, при равенстве — больший order_id»
        -- (01.07, задача 8). Нужны обе половины правила: группы, где quantity
        -- различает строки, и группы, где по нему ничья и работает уже tie-breaker.
        -- Без вторых перепутанное направление order_id ответа не изменит.
        ['01', 'приоритет quantity внутри товара в order_items', '2',
         'SELECT count(*) FROM (SELECT product_id FROM order_items GROUP BY 1 HAVING count(DISTINCT quantity) > 1) t'],
        ['01', 'при максимальном quantity больший номер заказа и более поздний момент дают разные строки', '2',
         'SELECT count(*) FROM (
             SELECT product_id FROM order_items oi JOIN orders USING (order_id)
             WHERE quantity=(SELECT max(x.quantity) FROM order_items x WHERE x.product_id=oi.product_id)
             GROUP BY 1 HAVING (array_agg(created_at ORDER BY order_id DESC))[1] < max(created_at)) t'],

        -- Построчное сравнение кортежей (01.07, задача 17).
        -- Каждая фиксированная пара после DISTINCT встречается максимум один раз.
        -- При неизвестном цвете наивное отрицание теряет только (NULL, NULL):
        -- для известного размера UNKNOWN AND FALSE даёт FALSE.
        ['01', 'исключаемое сочетание (black, размер не указан) повторяется до DISTINCT', '2',
         'SELECT count(*) FROM product_variants WHERE color = ''black'' AND size_label IS NULL'],
        ['01', 'потеря пары (NULL, NULL) при наивном отрицании', '1',
         'SELECT count(*) FROM (SELECT DISTINCT color,size_label FROM product_variants
             WHERE color IS NULL AND size_label IS NULL) t'],
        ['01', 'пары с неизвестным цветом, которые наивное отрицание сохраняет', '2',
         'SELECT count(DISTINCT size_label) FROM product_variants WHERE color IS NULL'],

        -- Типы данных (модуль 02): контраст нужен, чтобы поведение типа было видно.
        -- Одно значение без противоположного не показывает ни границы типа, ни ловушки.
        ['02', 'пустой массив против непустого', '2',
         'SELECT (SELECT count(*) FROM products WHERE cardinality(search_tags) = 0) + (SELECT count(*) FROM users WHERE cardinality(tags) = 0)'],
        ['02', 'пустой jsonb против заполненного', '2',
         'SELECT (SELECT count(*) FROM product_variants WHERE metadata = ''{}'') + (SELECT count(*) FROM payments WHERE payment_metadata = ''{}'')'],
        ['02', 'jsonb с вложенным объектом или массивом', '2',
         'SELECT count(*) FROM products p WHERE EXISTS (SELECT 1 FROM jsonb_each(p.attributes) e WHERE jsonb_typeof(e.value) IN (''object'', ''array''))'],
        ['02', 'текст с хвостовыми пробелами (char(n) против text)', '2',
         'SELECT count(*) FROM product_variants WHERE size_label <> rtrim(size_label) OR color <> rtrim(color)'],
        ['02', 'NULL в числовой колонке (COALESCE, NULLIF, строгость арифметики)', '2',
         'SELECT count(*) FROM products WHERE cost_price IS NULL'],
        ['02', 'текст в разном регистре (lower, ILIKE, collation)', '2',
         'SELECT (SELECT count(*) FROM users WHERE email <> lower(email)) + (SELECT count(*) FROM suppliers WHERE contact_email IS NOT NULL AND contact_email <> lower(contact_email))'],
        ['02', 'numeric с дробной частью против целых', '2',
         'SELECT count(*) FROM products WHERE price <> trunc(price)'],
        ['02', 'масштаб numeric(6,1): изменённые, точные и отсутствующие проценты', '2',
         'SELECT least(count(*) FILTER (WHERE percent_off<>percent_off::numeric(6,1)),
                       count(*) FILTER (WHERE percent_off=percent_off::numeric(6,1)),
                       count(*)-count(percent_off)) FROM discounts'],
        ['02', 'март Омска и UTC: различаются оба края месяца', '2',
         $q$SELECT least(count(*) FILTER (WHERE local_march AND NOT utc_march),
                        count(*) FILTER (WHERE utc_march AND NOT local_march))
             FROM (SELECT date_trunc('month',created_at AT TIME ZONE 'Asia/Omsk')=date '2024-03-01' AS local_march,
                          date_trunc('month',created_at AT TIME ZONE 'UTC')=date '2024-03-01' AS utc_march
                   FROM orders) t$q$],
        ['02', 'оба момента местной полуночи на границах марта Омска', '2',
         $q$SELECT count(DISTINCT created_at) FROM orders
             WHERE (created_at AT TIME ZONE 'Asia/Omsk') IN (timestamp '2024-03-01',timestamp '2024-04-01')$q$],
        ['02', 'дата заказа в Лос-Анджелесе отличается от даты UTC', '2',
         $q$SELECT count(*) FROM orders WHERE (created_at AT TIME ZONE 'America/Los_Angeles')::date <> (created_at AT TIME ZONE 'UTC')::date$q$],
        ['02', 'открытый и конечный срок скидки: обе группы', '2',
         'SELECT least(count(ends_at), count(*) - count(ends_at)) FROM discounts WHERE ends_at IS NULL OR ends_at > starts_at'],
        ['02', 'окончание исключено: различие [] и [)', '2',
         $q$SELECT count(*) FROM discounts WHERE ends_at <@ tstzrange(starts_at,ends_at,'[]') AND NOT ends_at <@ tstzrange(starts_at,ends_at)$q$],
        ['02', 'теги: хотя бы два элемента и альтернативы по расположению', '2',
         'SELECT count(*) FROM products WHERE cardinality(search_tags) >= 2'],
        ['02', 'теги office и chair: совпадение с обоими и ровно с одним', '2',
         $q$SELECT least(count(*) FILTER (WHERE search_tags @> ARRAY['office','chair']),
                         count(*) FILTER (WHERE NOT search_tags @> ARRAY['office','chair']))
            FROM products WHERE search_tags && ARRAY['office','chair']$q$],
        ['02', 'вложенные порты в документах: развертывание в несколько строк', '2',
         $q$SELECT count(*) FROM products WHERE jsonb_array_length(attributes -> 'ports') >= 2$q$],
        ['02', 'ввод целого: переполнение и неподходящий синтаксис', '2',
         $q$SELECT count(*) FROM (VALUES ('2147483648'),('1.2')) v(s) WHERE NOT pg_input_is_valid(s,'integer') AND pg_input_is_valid(s,'numeric')$q$],
        ['02', 'половины по обе стороны нуля: округление против усечения', '2',
         'SELECT count(*) FROM (VALUES (2.5),(-2.5)) v(x) WHERE round(x) <> trunc(x)'],
        ['02', 'точный процент комиссии выше порога, округлённый совпадает с ним', '2',
         'SELECT count(*) FROM (VALUES (2500,50.01),(5000,100.01)) v(amount,fee)
          WHERE fee * 100 > 2 * amount AND round(fee * 100 / amount,3) = 2'],
        ['02', 'разные цены, при которых округление сбора 1,75% по единице и по строке расходится', '2',
         'SELECT count(DISTINCT unit_price) FROM order_items WHERE quantity > 1
          AND quantity * round(unit_price * 0.0175, 2) <> round(quantity * unit_price * 0.0175, 2)'],
        ['02', 'одно и то же значение uuid в разных допустимых записях', '2',
         $q$SELECT count(*) FROM (VALUES ('550e8400e29b41d4a716446655440000'),('{550E8400-E29B-41D4-A716-446655440000}')) t(id) WHERE id <> id::uuid::text$q$],

        -- Сценарии соединений (модуль 03): каждый вид JOIN обязан иметь
        -- демонстрационный случай, иначе LEFT и INNER дают одинаковый результат.
        ['03', 'NULL-расширение LEFT JOIN: order_items без варианта', '2',
         'SELECT count(*) FROM order_items WHERE variant_id IS NULL'],
        ['03', 'NULL-расширение LEFT JOIN: orders без адреса доставки', '2',
         'SELECT count(*) FROM orders WHERE shipping_address_id IS NULL'],
        ['03', 'антисоединение: поставщики без товаров', '2',
         'SELECT count(*) FROM suppliers s WHERE NOT EXISTS (SELECT 1 FROM product_suppliers ps WHERE ps.supplier_id = s.supplier_id)'],
        ['03', 'антисоединение: скидки, не использованные ни в одном заказе', '2',
         'SELECT count(*) FROM discounts d WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.discount_id = d.discount_id)'],
        ['03', 'антисоединение: категории без товаров', '2',
         'SELECT count(*) FROM categories c WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.category_id)'],
        ['03', 'антисоединение: заказы без платежей', '2',
         'SELECT count(*) FROM orders o WHERE NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.order_id)'],
        ['03', 'заказы без позиций, без попыток и без обеих ветвей по отдельности', '2',
         'SELECT least(count(*) FILTER (WHERE NOT items AND attempts),
                       count(*) FILTER (WHERE items AND NOT attempts),
                       count(*) FILTER (WHERE NOT items AND NOT attempts))
          FROM (SELECT EXISTS (SELECT FROM order_items WHERE order_id=o.order_id) items,
                       EXISTS (SELECT FROM payments WHERE order_id=o.order_id) attempts FROM orders o) t'],
        ['03', 'антисоединение: товары без единой продажи', '2',
         'SELECT count(*) FROM products p WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.product_id)'],
        ['03', 'размножение строк: товары с несколькими поставщиками', '2',
         'SELECT count(*) FROM (SELECT product_id FROM product_suppliers GROUP BY 1 HAVING count(*) > 1) t'],
        ['03', 'размножение строк: товары в нескольких заказах', '2',
         'SELECT count(*) FROM (SELECT product_id FROM order_items GROUP BY 1 HAVING count(*) > 1) t'],
        ['03', 'один заказ с несколькими платежными попытками', '2',
         'SELECT count(*) FROM (SELECT order_id FROM payments GROUP BY 1 HAVING count(*) > 1) t'],
        ['03', 'заказы с попытками, но без captured: различие ON и WHERE', '2',
         $q$SELECT count(*) FROM (SELECT order_id FROM payments GROUP BY 1 HAVING bool_and(payment_status <> 'captured')) t$q$],
        ['03', 'пары категорий с общим родителем', '2',
         'SELECT count(*) FROM categories a JOIN categories b ON a.parent_category_id=b.parent_category_id AND a.category_id < b.category_id'],
        ['03', 'несколько возможных прошлых цен одной позиции', '2',
         'SELECT count(*) FROM (SELECT i.order_item_id FROM orders o JOIN order_items i USING(order_id) JOIN price_history h ON h.product_id=i.product_id AND h.valid_from<=o.created_at GROUP BY 1 HAVING count(*)>1) t'],
        ['03', 'отбор цены: два события различают противоположные приоритеты на равных датах', '2',
         'SELECT count(*) FROM (SELECT i.order_item_id FROM order_items i JOIN orders o USING(order_id)
         JOIN price_history h ON h.product_id=i.product_id AND h.valid_from=(
           SELECT max(h2.valid_from) FROM price_history h2 WHERE h2.product_id=i.product_id AND h2.valid_from<=o.created_at)
         GROUP BY i.order_item_id HAVING count(DISTINCT h.price)>1) t'],
        ['03', 'две попытки одной суммы в пределах заказа', '2',
         'SELECT count(*) FROM (SELECT order_id,amount FROM payments GROUP BY 1,2 HAVING count(*)>1) t'],
        ['03', 'история статуса: несколько переходов одного заказа', '2',
         'SELECT count(*) FROM (SELECT order_id FROM order_status_history GROUP BY 1 HAVING count(DISTINCT order_status)>2) t'],

        ['04', 'положительные списания по заказам в USD и вне USD', '2',
         $q$SELECT least(count(DISTINCT order_id) FILTER (WHERE currency_code='USD'),
                        count(DISTINCT order_id) FILTER (WHERE currency_code<>'USD'))
             FROM payments JOIN orders USING (order_id) WHERE payment_status='captured' AND amount>0$q$],
        ['04', 'статус captured в USD без известного момента списания', '2',
         $q$SELECT count(DISTINCT order_id) FROM payments JOIN orders USING (order_id)
             WHERE payment_status='captured' AND currency_code='USD' AND captured_at IS NULL$q$],
        ['04', 'одним способом оплачивают заказы в разных валютах', '2',
         $q$SELECT count(*) FROM (SELECT payment_method FROM payments JOIN orders USING (order_id)
             WHERE payment_status='captured' AND amount>0
             GROUP BY 1 HAVING count(DISTINCT currency_code)>1) t$q$],
        ['04', 'сумма клиента в USD теряет повторное списание при DISTINCT', '2',
         $q$SELECT count(*) FROM (SELECT user_id FROM payments JOIN orders USING (order_id)
             WHERE payment_status='captured' AND currency_code='USD'
             GROUP BY 1 HAVING sum(amount)<>sum(DISTINCT amount)) t$q$],
        ['04', 'группы с несколькими строками и повторной ценой', '2',
         'SELECT count(*) FROM (SELECT category_id FROM products GROUP BY 1 HAVING count(DISTINCT price)<count(*)) t'],
        ['04', 'группы с неизвестным рейтингом для сравнения COUNT', '2',
         'SELECT count(*) FROM (SELECT price FROM products GROUP BY 1 HAVING count(rating) < count(*)) t'],
        ['04', 'группы с дополненной строкой без фактических оплат', '2',
         'SELECT count(*) FROM orders o LEFT JOIN payments p USING(order_id) WHERE p.payment_id IS NULL'],
        ['04', 'различные состояния внутри групп для FILTER и HAVING', '2',
         'SELECT count(*) FROM (SELECT order_id FROM payments GROUP BY 1 HAVING count(DISTINCT payment_status)>1) t'],
        ['04', 'несколько реальных NULL, отличимых от итогов', '2',
         'SELECT count(*) FROM products WHERE rating IS NULL'],
        ['04', 'среднее и медиана цены позиции различны по группам количества', '2',
         'SELECT count(*) FROM (SELECT quantity FROM order_items GROUP BY 1 HAVING avg(unit_price)::float8 <> percentile_cont(0.5) WITHIN GROUP(ORDER BY unit_price)) t'],
        ['04', 'сбор списка позиций: несколько разных значений', '2',
         'SELECT count(*) FROM (SELECT order_id FROM order_items GROUP BY 1 HAVING count(DISTINCT product_id)>1) t'],
        ['04', 'покупатель встречается в нескольких срезах, итоги по аудитории неаддитивны', '2',
         'SELECT count(*) FROM (SELECT user_id FROM orders GROUP BY 1 HAVING count(DISTINCT order_status)>1) t'],
        ['04', 'у метода достаточно списаний для непустой статистики', '2',
         $q$SELECT count(*) FROM (SELECT payment_method FROM payments WHERE payment_status='captured' GROUP BY 1 HAVING count(*)>=2) t$q$],
        ['04', 'два типа неопределенности корреляции: нулевая вариация и неполная пара', '2',
         'SELECT count(*) FROM (SELECT g FROM (VALUES (1,1,2),(1,1,3),(2,1,NULL),(2,2,5)) v(g,x,y) GROUP BY g HAVING corr(y,x) IS NULL AND regr_count(y,x)=3-g) s'],

        ['05', 'пустые, полностью купленные и частично купленные списки желаний', '2',
         'SELECT least(count(*) FILTER (WHERE wishes=0), count(*) FILTER (WHERE wishes=bought AND wishes>0),
                       count(*) FILTER (WHERE bought BETWEEN 1 AND wishes-1))
          FROM (SELECT u.user_id,count(w.product_id) wishes,count(p.product_id) bought
                FROM users u LEFT JOIN wishlist_items w USING(user_id)
                LEFT JOIN (SELECT DISTINCT user_id,product_id FROM orders JOIN order_items USING(order_id)) p
                  ON p.user_id=w.user_id AND p.product_id=w.product_id GROUP BY 1) t'],
        ['05', 'совпавшая пара желаемого и покупки: полное и частичное погашение', '2',
         'SELECT least(count(*) FILTER (WHERE n=1),count(*) FILTER (WHERE n>1))
          FROM (SELECT user_id,product_id,count(*) n FROM orders JOIN order_items USING(order_id)
                JOIN wishlist_items USING(user_id,product_id) GROUP BY 1,2) t'],
        ['05', 'скалярный подзапрос на платежах: ноль и несколько строк', '2',
         'SELECT least(count(*) FILTER(WHERE n=0),count(*) FILTER(WHERE n>1)) FROM (SELECT order_id,count(payment_id) n FROM orders LEFT JOIN payments USING(order_id) GROUP BY 1) t'],
        ['05', 'NOT IN с NULL расходится с NOT EXISTS для категорий', '2',
         'SELECT count(*) FROM categories c WHERE NOT EXISTS(SELECT FROM products p WHERE p.category_id=c.category_id) AND (c.category_id NOT IN (SELECT category_id FROM products)) IS NULL'],
        ['05', 'повторяющиеся идентификаторы в обеих ветвях INTERSECT ALL', '2',
         'SELECT count(*) FROM (SELECT product_id FROM order_items GROUP BY 1 HAVING count(*)>1 INTERSECT SELECT product_id FROM price_history GROUP BY 1 HAVING count(*)>1) t'],
        -- 05.05: при смене направления второго ключа меняется состав первой пары.
        -- Обратное направление для двух последних заказов проверяется в 07.07.
        ['05', 'у покупателя второй и третий от начала заказы одновременны', '2',
         'SELECT count(*) FROM (SELECT user_id FROM (
             SELECT user_id,rank() OVER (PARTITION BY user_id ORDER BY created_at) AS pos
             FROM orders) o WHERE pos=2 GROUP BY 1 HAVING count(*)>1) t'],
        ['05', 'у заказов в последней паре клиента несколько максимальных попыток captured', '2',
         $q$WITH recent AS (
                SELECT order_id,row_number() OVER (PARTITION BY user_id ORDER BY created_at DESC,order_id DESC) AS pos
                FROM orders
             ), amounts AS (
                SELECT order_id,amount,max(amount) OVER (PARTITION BY order_id) AS largest
                FROM recent JOIN payments USING (order_id) WHERE pos<=2 AND payment_status='captured'
             )
             SELECT count(*) FROM (SELECT order_id FROM amounts WHERE amount=largest
                GROUP BY 1 HAVING count(*)>1) t$q$],
        ['05', 'два независимых множества фактов: позиции и платежи', '2',
         'SELECT count(*) FROM (SELECT order_id FROM order_items JOIN payments USING (order_id) GROUP BY 1 HAVING count(DISTINCT payment_id)>=2 AND count(DISTINCT order_item_id)>=2) q'],
        ['05', 'выбор цены по времени конкретной продажи: несколько кандидатов на верхней границе', '2',
         'SELECT count(*) FROM order_items i JOIN orders o USING(order_id) WHERE (SELECT count(*) FROM price_history p WHERE p.product_id=i.product_id AND p.valid_from=(SELECT max(h.valid_from) FROM price_history h WHERE h.product_id=i.product_id AND h.valid_from<=o.created_at))>1'],
        ['05', 'для корреляции нужны и покупатели с историей, и без нее', '2',
         'SELECT least(count(*) FILTER(WHERE seen),count(*) FILTER(WHERE NOT seen)) FROM (SELECT EXISTS (SELECT FROM orders o WHERE o.user_id=u.user_id) seen FROM users u) t'],

        ['06', '1–10 апреля Омска: заказы до периода со списанием внутри и внутри со списанием позже', '2',
         $q$WITH bounds AS (SELECT timestamp '2024-04-01' AT TIME ZONE 'Asia/Omsk' lo,
                                   timestamp '2024-04-11' AT TIME ZONE 'Asia/Omsk' hi)
            SELECT least(count(DISTINCT order_id) FILTER (WHERE created_at<lo AND captured_at>=lo AND captured_at<hi),
                         count(DISTINCT order_id) FILTER (WHERE created_at>=lo AND created_at<hi AND captured_at>=hi))
            FROM orders JOIN payments USING(order_id) CROSS JOIN bounds
            WHERE currency_code='USD' AND payment_status='captured' AND amount>0$q$],
        ['06', 'повторное сопоставление позиций и платежей размножает платежи', '2',
         'SELECT count(*) FROM (SELECT p.order_id FROM payments p JOIN order_items i USING(order_id) GROUP BY 1 HAVING count(*)>count(DISTINCT payment_id)) t'],
        ['06', 'корни дерева категорий с потомками', '2',
         'SELECT count(DISTINCT parent_category_id) FROM categories'],
        ['06', 'в учебном дереве листья на двух глубинах, в том числе две ветви с четырьмя уровнями', '2',
         'WITH RECURSIVE e(a,b) AS (VALUES (1,2),(1,3),(1,4),(2,5),(3,6),(5,7),(6,8)), w(n,d) AS (SELECT 1,1 UNION ALL SELECT e.b,d+1 FROM w JOIN e ON w.n=e.a WHERE d<5) SELECT least(count(DISTINCT d),count(*) FILTER(WHERE d=4)) FROM w WHERE NOT EXISTS(SELECT FROM e WHERE a=n)'],
        ['06', 'контрольный граф: оба пути из 1 достигают 4 и замыкают цикл', '2',
         'WITH RECURSIVE e(a,b) AS (VALUES (1,2),(1,3),(2,4),(3,4),(4,1)), w(n,path,cycle) AS (SELECT 1, ARRAY[1], false UNION ALL SELECT e.b, path||e.b, e.b=ANY(path) FROM w JOIN e ON w.n=e.a WHERE NOT cycle) SELECT count(DISTINCT path) FROM w WHERE cycle AND n=1 AND cardinality(path)=4'],
        ['06', 'фильтр по разным веткам отчета оставляет непустые подмножества', '2',
         $q$SELECT least(count(*) FILTER(WHERE order_status='paid'), count(*) FILTER(WHERE order_status='delivered')) FROM orders$q$],
        ['06', 'у двух месяцев календаря есть и пустые дни, и несколько дат оформления заказов', '2',
         $q$SELECT count(*) FROM (SELECT date_trunc('month',created_at AT TIME ZONE 'UTC') AS mon FROM orders GROUP BY 1
          HAVING count(DISTINCT (created_at AT TIME ZONE 'UTC')::date) BETWEEN 2 AND 27) t$q$],

        ['07', 'пропуск фильтра USD меняет оба заказа на первой странице', '2',
         $q$WITH totals AS (
                SELECT order_id,currency_code,sum(amount) AS total FROM payments JOIN orders USING (order_id)
                WHERE payment_status='captured' GROUP BY 1,2
             )
             SELECT count(*) FROM totals WHERE currency_code<>'USD'
                 AND total>(SELECT max(total) FROM totals WHERE currency_code='USD')$q$],
        ['07', 'склад: у варианта есть соседние даты UTC с повторами и отдельный разрыв', '2',
         $q$WITH days AS (
                SELECT variant_id,(created_at AT TIME ZONE 'UTC')::date d,count(*) n
                FROM inventory_events GROUP BY 1,2
             ), gaps AS (
                SELECT variant_id,d-lag(d) OVER w AS gap,n+lag(n) OVER w AS events
                FROM days WINDOW w AS (PARTITION BY variant_id ORDER BY d)
             )
             SELECT count(*) FROM (SELECT variant_id FROM gaps GROUP BY 1
                 HAVING bool_or(gap=1 AND events>2) AND bool_or(gap>1)) t$q$],
        ['07', 'паузы внутри заказа: меньше, ровно и больше 24 часов', '2',
         $q$SELECT least(count(DISTINCT order_id) FILTER (WHERE gap<interval '24 hours'),
                        count(DISTINCT order_id) FILTER (WHERE gap=interval '24 hours'),
                        count(DISTINCT order_id) FILTER (WHERE gap>interval '24 hours'))
             FROM (SELECT order_id,changed_at-lag(changed_at) OVER
                          (PARTITION BY order_id ORDER BY changed_at,history_id) gap
                   FROM order_status_history) t$q$],
        ['07', 'несколько групп равных сумм платежей', '2',
         'SELECT count(*) FROM (SELECT amount FROM payments GROUP BY 1 HAVING count(*)>1) t'],
        ['07', 'у покупателя второй и третий с конца заказы одновременны', '2',
         'SELECT count(*) FROM (SELECT user_id FROM (
             SELECT user_id,rank() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS pos
             FROM orders) o WHERE pos=2 GROUP BY 1 HAVING count(*)>1) t'],
        ['07', 'ничья за последний заказ покупателя до 1 апреля UTC', '2',
         $q$SELECT count(*) FROM (SELECT user_id FROM (
                SELECT user_id,rank() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS pos
                FROM orders WHERE created_at<'2024-04-01 00:00+00') o
             WHERE pos=1 GROUP BY 1 HAVING count(*)>1) t$q$],
        ['07', 'соседние цены различны внутри истории', '2',
         'SELECT count(*) FROM (SELECT product_id FROM price_history GROUP BY 1 HAVING count(DISTINCT price)>1) t'],
        ['07', 'несколько разделов с ничьими по цене товара', '2',
         'SELECT count(*) FROM (SELECT category_id FROM products GROUP BY 1 HAVING count(*)>count(DISTINCT price)) t'],
        ['07', 'журнал 07.03: в обе стороны есть и разрывы больше двух, и три момента в пределах двух единиц', '2',
         $q$WITH e(t) AS (VALUES (1),(1),(3),(5),(5),(6),(2),(4),(10),(10),(14),(15),(16)),
                 gaps AS (
                    SELECT t, t-lag(t) OVER w AS prev_gap, t-lag(t,2) OVER w AS prev_span,
                              lead(t) OVER w-t AS next_gap, lead(t,2) OVER w-t AS next_span
                    FROM e GROUP BY t WINDOW w AS (ORDER BY t)
                 )
            SELECT least(count(*) FILTER (WHERE prev_gap>2), count(*) FILTER (WHERE next_gap>2),
                         count(*) FILTER (WHERE prev_span<=2), count(*) FILTER (WHERE next_span<=2))
            FROM gaps$q$],
        ['07', 'контрольный конкурс 07.02: на границе второго места различимы все три правила отбора', '2',
         $q$WITH scores(cat,id,rating) AS (VALUES
             (91,1,5),(91,2,5),(91,3,5),(91,4,4),
             (92,5,4),(92,6,4),(92,7,4),(92,8,3),(92,9,3),
             (93,10,5),(93,11,4),(93,12,4),(93,13,NULL)
           ), levels AS (
             SELECT cat, rating, count(*) AS n,
                    row_number() OVER (PARTITION BY cat ORDER BY rating DESC) AS level_no
             FROM scores WHERE rating IS NOT NULL GROUP BY cat, rating
           )
           SELECT count(*) FROM levels AS first_level
           JOIN levels AS second_level USING (cat)
           WHERE first_level.level_no = 1 AND first_level.n > 2
             AND second_level.level_no = 2$q$],
        ['07', 'две серии на точной границе и за ней', '2',
         'SELECT count(*) FROM (VALUES (0,30,61),(10,40,80)) t(a,b,c) WHERE b-a=30 AND c-b>30'],
        ['07', 'по одной цене несколько строк: умолчание рамки не равно построчному итогу', '2',
         'SELECT count(DISTINCT category_id) FROM (
           SELECT category_id, count(*) OVER(PARTITION BY category_id ORDER BY price) AS peers_n,
                  count(*) OVER(PARTITION BY category_id ORDER BY price,product_id ROWS UNBOUNDED PRECEDING) AS step_n FROM products
          ) q WHERE peers_n <> step_n'],
        ['07', 'события с совпавшим временем в двух журналах: важен второй ключ', '2',
         'SELECT count(DISTINCT src) FROM (
           SELECT 1 AS src FROM price_history GROUP BY product_id,valid_from HAVING count(DISTINCT price)>1
           UNION ALL SELECT 2 FROM order_status_history GROUP BY order_id,changed_at HAVING count(DISTINCT history_id)>1
          ) q'],
        ['07', 'для скользящего расчета важны дни без событий', '2',
         $q$SELECT count(*) FROM (SELECT d-lag(d) OVER (ORDER BY d) AS gap
          FROM (SELECT DISTINCT (created_at AT TIME ZONE 'UTC')::date AS d FROM orders) x) t WHERE gap>1$q$],

        -- Для лабораторий проверяются входные данные и доступные наблюдения.
        -- SELECT не воспроизводит запись, конкуренцию, аварию или восстановление.
        ['08', 'доступ к собственной схеме и защита academy', '2',
         $q$SELECT count(*) FROM (VALUES ('sandbox',true),('academy',false)) t(s,ok) WHERE has_schema_privilege(s,'CREATE')=ok AND has_schema_privilege(s,'USAGE')$q$],
        ['08', 'неоднозначные источники для UPDATE FROM и upsert', '2',
         'SELECT count(*) FROM (SELECT order_id FROM payments GROUP BY 1 HAVING count(*)>1) t'],
        ['08', 'источник для выгрузки с NULL и с заполненной датой', '2',
         'SELECT least(count(paid_at),count(*)-count(paid_at)) FROM payments'],
        ['08', 'контрольный цикл распределения: перекос 80/20 в каждой группе', '2',
         'SELECT count(*) FROM (SELECT i%2 FROM generate_series(1,1000) i GROUP BY 1 HAVING count(*) FILTER(WHERE i%10<8) = 400) t'],
        ['08', 'события для поправок и последняя версия дают разные величины', '2',
         'SELECT count(*) FROM (SELECT id FROM (VALUES (1,1,4),(1,2,-1),(2,3,6),(2,4,-3)) d(id,seq,v)
           GROUP BY id HAVING sum(v)<>(array_agg(v ORDER BY seq DESC))[1]) t'],
        ['08', 'при равенстве последних версий максимальный номер сообщения относится к старой версии', '2',
         'WITH input(id,rev,seq,qty) AS (VALUES (1,2,3,9),(1,2,4,8),(1,1,7,11),(2,2,5,4),(2,2,6,6),(2,1,8,12)),
               ranked AS (SELECT *, max(rev) OVER (PARTITION BY id) AS latest FROM input)
          SELECT count(*) FROM (SELECT id FROM ranked GROUP BY id
            HAVING count(DISTINCT qty) FILTER (WHERE rev=latest)>1
               AND (array_agg(qty ORDER BY rev DESC,seq DESC))[1]<>(array_agg(qty ORDER BY seq DESC))[1]) t'],
        ['08', 'равная ревизия с разным содержимым нарушает контракт поставки', '2',
         'SELECT count(*) FROM (SELECT id,rev FROM (VALUES (1,2,3),(1,2,4),(2,1,6),(2,1,7)) d(id,rev,qty)
           GROUP BY id,rev HAVING count(DISTINCT qty)>1) t'],
        ['08', 'внутри партии противоречий нет, но количество не совпадает с сохранённой версией', '2',
         $q$WITH saved(code,rev,qty) AS (VALUES ('a',4,5),('e',1,1)),
                  incoming(batch,code,rev,qty) AS (VALUES (3,'z',1,9),(3,'a',4,6),(4,'z',1,9),(4,'e',1,2))
            SELECT count(*) FROM (SELECT batch FROM incoming i LEFT JOIN saved s USING(code,rev)
               GROUP BY batch HAVING count(DISTINCT (code,rev))=count(*)
                 AND bool_or(i.qty<>s.qty) AND bool_or(code='z' AND s.code IS NULL)) t$q$],
        ['08', 'текстовый импорт отделяет ошибки типа от отрицательного количества', '2',
         $q$SELECT least(count(*) FILTER(WHERE NOT pg_input_is_valid(s,'integer')),
                    count(*) FILTER(WHERE CASE WHEN pg_input_is_valid(s,'integer') THEN s::int<0 END))
            FROM (VALUES ('?'),('2147483648'),('-2'),('-1')) t(s)$q$],
        ['09', 'непустые ссылки и NULL в данных заказов', '2',
         'SELECT least(count(discount_id),count(*)-count(discount_id)) FROM orders'],
        ['09', 'пересечение и разрыв периодов, включая открытые сроки', '2',
         'SELECT least(count(*) FILTER(WHERE hit),count(*) FILTER(WHERE NOT hit)) FROM (SELECT tstzrange(a.starts_at,a.ends_at) && tstzrange(b.starts_at,b.ends_at) hit FROM discounts a JOIN discounts b ON a.discount_id<b.discount_id) t'],
        ['09', 'конечные периоды: пересечение против смежности на двух стыках', '2',
         $q$SELECT count(*) FROM (VALUES (1,3,4),(5,9,15)) v(a,b,c) WHERE int4range(a,b,'[]') && int4range(b,c) AND int4range(a,b) -|- int4range(b,c)$q$],
        ['09', 'ключи, ссылки и проверки доступны в каталоге', '2',
         $q$SELECT min(n) * (count(*)=3)::int FROM (SELECT contype,count(*) n FROM pg_constraint WHERE connamespace='academy'::regnamespace AND contype IN ('p','f','c') GROUP BY 1) t$q$],
        ['09', 'составные типы строк с привязкой к учебным таблицам', '2',
         $q$SELECT count(*) FROM pg_type t JOIN pg_class c ON t.typrelid=c.oid WHERE t.typnamespace='academy'::regnamespace AND t.typtype='c' AND c.relkind='r'$q$],
        ['09', 'несколько магазинов с повтором пропуска в необязательном внешнем коде', '2',
         'SELECT count(*) FROM (SELECT shop FROM (VALUES (1,NULL),(1,NULL),(2,NULL),(2,NULL)) v(shop,code)
           GROUP BY shop HAVING count(*)>1 AND count(code)=0) t'],
        ['09', 'частично пустая ссылка: MATCH SIMPLE и MATCH FULL различимы для каждой позиции', '2',
         'SELECT count(*) FROM (VALUES (1,NULL),(NULL,1)) v(owner_id,dest) WHERE num_nonnulls(owner_id,dest)=1'],
        ['09', 'полное покрытие и разрыв для двух соседних и двух разрозненных пар периодов', '2',
         'SELECT least(count(*) FILTER(WHERE ok),count(*) FILTER(WHERE NOT ok)) FROM (
           SELECT i,range_agg(r) @> int4range(1,6) AS ok
           FROM generate_series(1,4) AS g(i) CROSS JOIN LATERAL (VALUES (int4range(1,3)),(int4range(3+i%2,6))) AS v(r)
           GROUP BY i) t'],
        ['09', 'преобразование к целому теряет различия в двух парах строк', '2',
         $q$SELECT count(*) FROM (SELECT code::int FROM (VALUES ('07'),('7'),('01'),('1')) v(code)
           GROUP BY code::int HAVING count(DISTINCT code)>1) t$q$],
        ['09', '09.06: совпадение цены и расхождения обоих знаков в позициях заказов', '2',
         'SELECT least(count(*) FILTER (WHERE unit_price=price),
                       count(*) FILTER (WHERE unit_price>price),
                       count(*) FILTER (WHERE unit_price<price))
          FROM order_items JOIN products USING (product_id)'],
        ['09', 'контроль 09.06: разница между продажей и каталогом обоих знаков', '2',
         'SELECT count(DISTINCT sign((sold-now_price)*qty))
          FROM (VALUES (1,7,2,15,10),(2,8,3,8,10),(3,7,1,10,10)) v(id,product,qty,sold,now_price)
          WHERE sold<>now_price AND qty>1'],
        ['10', 'для пары сессий доступны как минимум два ключа', '2',
         'SELECT count(*) FROM products WHERE product_id IN (1,2)'],
        ['10', 'роль видит собственный сеанс и блокировки чтения', '2',
         'SELECT (EXISTS(SELECT FROM pg_stat_activity WHERE pid=pg_backend_pid()))::int + (EXISTS(SELECT FROM pg_locks WHERE pid=pg_backend_pid() AND granted))::int'],
        ['10', 'версии строк и физические адреса доступны наблюдению', '2',
         'SELECT count(DISTINCT ctid) FROM orders WHERE xmin IS NOT NULL'],
        ['10', 'для диагностики различаются ожидание, запрос, простой и проверка цикла', '4',
         $q$SELECT count(*) FROM pg_settings WHERE name IN
           ('lock_timeout','statement_timeout','idle_in_transaction_session_timeout','deadlock_timeout') AND setting IS NOT NULL$q$],
        ['10', 'равное число дежурных не доказывает неизменность ключей', '2',
         'SELECT count(*) FROM (VALUES (1,ARRAY[1,2],ARRAY[2,3]),(2,ARRAY[1,2],ARRAY[1,3])) d(team,before_ids,after_ids)
          WHERE cardinality(before_ids)=cardinality(after_ids) AND before_ids<>after_ids'],
        ['10', 'модель доставки: повтор ключа с несовместимой суммой', '2',
         $q$SELECT count(*) FROM (SELECT consumer,id FROM
           (VALUES ('a',1,9),('a',1,9),('b',1,9),('a',2,5),('a',1,10),('b',1,8)) v(consumer,id,amount)
           GROUP BY consumer,id HAVING count(DISTINCT amount)>1) disputed$q$],
        ['11', 'доступные страницы и индексы heap', '2',
         $q$SELECT count(*) FROM pg_class WHERE relnamespace='academy'::regnamespace AND relkind='r' AND relhasindex AND pg_relation_size(oid)>0$q$],
        ['11', 'office и mouse: слова встречаются только по разные стороны границы полей', '2',
         $q$SELECT count(*) FROM product_reviews,
                    plainto_tsquery('english','office mouse') q
             WHERE to_tsvector('english',concat_ws(' ',review_title,review_body)) @@ q
               AND NOT (to_tsvector('english',coalesce(review_title,'')) @@ q
                     OR to_tsvector('english',coalesce(review_body,'')) @@ q)$q$],
        ['11', 'при пропуске одного поля поиск в другом даёт совпадения и несовпадения', '2',
         $q$WITH fields(title,body) AS (VALUES ('Office mouse',NULL),(NULL,'Mouse for the office'),
                                                ('Office',NULL),(NULL,'Mouse')),
                  matches AS (SELECT to_tsvector('english',concat_ws(' ',title,body)) @@ q AS found,
                                     to_tsvector('english',title || ' ' || body) @@ q AS strict_match
                              FROM fields, plainto_tsquery('english','office mouse') q)
            SELECT least(count(*) FILTER (WHERE found AND strict_match IS NULL),
                         count(*) FILTER (WHERE NOT found)) FROM matches$q$],
        ['11', 'поиск по всему отзыву и по полям: лишние и потерянные ключи', '2',
         $q$WITH matches AS (
                SELECT to_tsvector('english',concat_ws(' ',review_title,review_body)) @@ q AS combined,
                       to_tsvector('english',coalesce(review_title,'')) @@ q
                    OR to_tsvector('english',coalesce(review_body,'')) @@ q AS separate
                FROM product_reviews, websearch_to_tsquery('english','"solid office" OR great -warm') q
             )
             SELECT least(count(*) FILTER (WHERE combined AND NOT separate),
                          count(*) FILTER (WHERE separate AND NOT combined)) FROM matches$q$],
        ['11', 'ничья за третью строку отзыва: меняется состав первой тройки', '2',
         $q$WITH scores AS (
                SELECT review_id,2*ts_rank(title,q)+ts_rank(body,q) AS score
                FROM (SELECT review_id,to_tsvector('english',coalesce(review_title,'')) title,
                                       to_tsvector('english',coalesce(review_body,'')) body FROM product_reviews) v,
                     websearch_to_tsquery('english','"solid office" OR great -warm') q
                WHERE title @@ q OR body @@ q
             )
             SELECT CASE WHEN min(score)=max(score) THEN count(*) ELSE 0 END
             FROM (SELECT score FROM scores ORDER BY score DESC,review_id OFFSET 2 LIMIT 2) edge$q$],
        ['11', 'поля GIN: непустой массив и объект с вложением', '2',
         $q$SELECT count(*) FROM products WHERE attributes ? 'brand' AND cardinality(search_tags)>0$q$],
        ['11', 'полнотекстовый поиск: совпадения и пропуски', '2',
         $q$SELECT least(count(*) FILTER(WHERE hit),count(*) FILTER(WHERE NOT hit)) FROM (SELECT to_tsvector('simple', array_to_string(search_tags,' ')) @@ plainto_tsquery('simple','office') hit FROM products) t$q$],
        ['11', 'отзыв содержит только одну из двух частей документа', '2',
         'SELECT count(*) FROM product_reviews WHERE (review_title IS NULL)<>(review_body IS NULL)'],
        ['11', 'поиск массива: полное вхождение и только пересечение', '2',
         $q$SELECT least(count(*) FILTER(WHERE search_tags @> ARRAY['office','chair']),
                         count(*) FILTER(WHERE NOT search_tags @> ARRAY['office','chair']))
            FROM products WHERE search_tags && ARRAY['office','chair']$q$],
        ['11', 'частичная уникальность допускает несколько адресов при одном основном', '2',
         'SELECT count(*) FROM (SELECT user_id FROM addresses GROUP BY 1 HAVING count(*)>1 AND count(*) FILTER(WHERE is_primary)=1) a'],
        ['11', 'разные классы GIN на массивах и документах', '2',
         $q$SELECT count(DISTINCT opcname) FROM pg_opclass c JOIN pg_index i ON i.indclass[0]=c.oid
            WHERE i.indrelid='academy.products'::regclass AND opcname IN ('array_ops','jsonb_ops') AND opcmethod=(SELECT oid FROM pg_am WHERE amname='gin')$q$],
        ['12', 'март Алматы и UTC: различаются оба края месяца', '2',
         $q$SELECT least(count(*) FILTER (WHERE local_march AND NOT utc_march),
                        count(*) FILTER (WHERE utc_march AND NOT local_march))
             FROM (SELECT date_trunc('month',created_at AT TIME ZONE 'Asia/Almaty')=date '2024-03-01' AS local_march,
                          date_trunc('month',created_at AT TIME ZONE 'UTC')=date '2024-03-01' AS utc_march
                   FROM orders) t$q$],
        ['12', 'оба момента местной полуночи на границах марта Алматы', '2',
         $q$SELECT count(DISTINCT created_at) FROM orders
             WHERE (created_at AT TIME ZONE 'Asia/Almaty') IN (timestamp '2024-03-01',timestamp '2024-04-01')$q$],
        ['12', 'несколько разных селективностей по статусам', '2',
         'SELECT count(DISTINCT n) FROM (SELECT order_status,count(*) n FROM orders GROUP BY 1) t'],
        ['12', 'пересечение предикатов: UNION ALL создает дубли', '2',
         $q$SELECT count(*) FROM products WHERE price>=100 AND status='active'$q$],
        ['12', 'наборы связей с разной мощностью для чтения loops', '2',
         'SELECT count(DISTINCT n) FROM (SELECT order_id,count(*) n FROM order_items GROUP BY 1) t'],
        ['12', 'внутри товара есть отзывы с равными голосами и нумерация отличается от общей', '2',
         'WITH positions AS (
             SELECT product_id, helpful_votes,
                    row_number() OVER (PARTITION BY product_id ORDER BY helpful_votes DESC,review_id) AS within_product,
                    row_number() OVER (ORDER BY helpful_votes DESC,review_id) AS overall
             FROM product_reviews)
          SELECT count(DISTINCT product_id) FROM (
             SELECT product_id,helpful_votes FROM positions GROUP BY product_id,helpful_votes
             HAVING count(*)>1 AND bool_or(within_product<>overall)) t'],
        ['12', 'разбиение OR: пересечение и неизвестное первое условие при доставке', '2',
         $q$SELECT least(count(*) FILTER (WHERE discount_id=3),count(*) FILTER (WHERE discount_id IS NULL))
            FROM orders WHERE order_status='delivered'$q$],
        ['12', 'переходы времени: местный день с длиной меньше и больше 24 часов', '2',
         $q$SELECT count(DISTINCT ((d+1)::timestamp AT TIME ZONE zone)-(d::timestamp AT TIME ZONE zone))
            FROM (VALUES ('Europe/Berlin',DATE '2024-03-31'),('Europe/Berlin',DATE '2024-10-27'),
                  ('America/New_York',DATE '2024-03-10'),('America/New_York',DATE '2024-11-03')) s(zone,d)
            WHERE ((d+1)::timestamp AT TIME ZONE zone)-(d::timestamp AT TIME ZONE zone)<>interval '24 hours'$q$],
        ['12', 'повторные вызовы поиска позиций у одного покупателя с разными кратностями', '2',
         'SELECT count(DISTINCT n) FROM (SELECT order_id,count(*) n FROM orders JOIN order_items USING(order_id) WHERE user_id=1 GROUP BY 1) t'],
        ['12', 'две пары, для которых независимость завышает или занижает частоту', '2',
         $q$WITH f AS (SELECT s,c,n,sum(n) OVER(PARTITION BY s) ns,sum(n) OVER(PARTITION BY c) nc,
                              sum(n) OVER() nt FROM (VALUES ('ok','web',80),('pending','app',19),('failed','app',1)) x(s,c,n))
            SELECT count(*) FROM f WHERE n*nt<>ns*nc$q$],
        ['13', 'NULL и известные аргументы для STRICT', '2',
         'SELECT least(count(cost_price),count(*)-count(cost_price)) FROM products'],
        ['13', 'функции разных категорий изменчивости', '3',
         $q$SELECT count(DISTINCT provolatile) FROM pg_proc WHERE pronamespace='pg_catalog'::regnamespace AND proname IN ('lower','now','clock_timestamp')$q$],
        ['13', 'языки и право создания функций', '2',
         $q$SELECT count(*) FROM pg_language WHERE lanname IN ('sql','plpgsql') AND has_language_privilege(oid,'USAGE')$q$],
        ['13', 'для сигнатуры поиска есть отсутствие, единственная строка и несколько попыток', '2',
         'SELECT least(count(*) FILTER(WHERE n=0),count(*) FILTER(WHERE n=1),count(*) FILTER(WHERE n>1)) FROM
           (SELECT o.order_id,count(payment_id) n FROM orders o LEFT JOIN payments p USING(order_id) GROUP BY 1) t'],
        ['13', 'обычное неравенство теряет обе смены известности остатка в журнале', '2',
         'SELECT count(*) FROM (VALUES (NULL,5),(5,NULL),(5,5),(2,5)) a(x,y)
           WHERE (x<>y) IS UNKNOWN AND x IS DISTINCT FROM y'],
        ['13', 'скидка на позицию и скидка на каждую единицу дают разные суммы заказа', '2',
         'SELECT count(DISTINCT order_id) FROM order_items
          WHERE order_id IN (5,6) AND quantity>1 AND line_discount>0'],
        ['13', 'две порции имеют равные цены на стыке при самостоятельной пагинации', '2',
         'SELECT count(*) FROM (SELECT price,lead(price) OVER w AS following,row_number() OVER w AS n FROM products
            WHERE category_id=3 WINDOW w AS (ORDER BY price,product_id)) t WHERE price=following AND n%2=0'],
        ['14', 'SELECT разрешен, запись запрещена, роль без обхода RLS', '2',
         $q$SELECT count(*) FROM pg_class c JOIN pg_roles r ON r.rolname=current_user WHERE c.relnamespace='academy'::regnamespace AND c.relkind='r' AND NOT (r.rolsuper OR r.rolbypassrls) AND has_table_privilege(c.oid,'SELECT') AND NOT has_table_privilege(c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')$q$],
        ['14', 'настройки минимум трех контекстов', '3',
         $q$SELECT count(DISTINCT context) FROM pg_settings WHERE context IN ('user','sighup','postmaster')$q$],
        ['14', 'видимость счетчиков обслуживания', '2',
         $q$SELECT count(*) FROM pg_stat_user_tables WHERE schemaname='academy' AND n_dead_tup IS NOT NULL$q$],
        ['14', 'владельцы обеих схем соответствуют границе чтения и записи', '2',
         $q$SELECT count(*) FROM pg_namespace WHERE (nspname='academy' AND nspowner='sql_admin'::regrole)
              OR (nspname='sandbox' AND nspowner=current_user::regrole)$q$],
        ['14', 'фильтрация существующей версии и запрет новой дают разные исходы', '2',
         'SELECT count(DISTINCT old_ok) FROM (VALUES (true,false),(false,true),(true,true),(false,false)) t(old_ok,new_ok)
             WHERE old_ok IS DISTINCT FROM new_ok'],
        ['14', 'на обоих порогах автообслуживания важно строгое превышение', '2',
         'SELECT count(*) FROM (VALUES (1000000,0.2,200050),(50000,0.1,5050)) t(n,k,x)
             WHERE x=50+n*k AND x+1>50+n*k'],
        ['14', 'накопительные метрики могут давать нулевую дельту или терять непрерывность', '2',
         $q$SELECT count(*) FROM (VALUES (10,10,true),(100,210,false),(10,30,true)) t(a,b,same_series)
             WHERE NOT same_series OR b<=a$q$],
        ['15', 'контрольные точки и параметры записи WAL доступны для чтения', '4',
         $q$SELECT count(*) FROM pg_settings WHERE name IN ('wal_level','checkpoint_timeout','fsync','synchronous_commit')$q$],
        ['15', 'несколько месяцев для секционирования', '2',
         $q$SELECT count(DISTINCT date_trunc('month',created_at AT TIME ZONE 'UTC')) FROM orders$q$],
        ['15', 'сверка: заказы без платежей и с повторными попытками', '2',
         'SELECT least(count(*) FILTER(WHERE n=0),count(*) FILTER(WHERE n>1)) FROM (SELECT order_id,count(payment_id) n FROM orders LEFT JOIN payments USING(order_id) GROUP BY 1) t'],
        ['15', 'возвраты с известной суммой и разными исходами', '2',
         'SELECT least(count(refund_amount),count(DISTINCT return_status)) FROM returns'],
        ['15', 'у заказов независимые множественные позиции и платежи', '2',
         'SELECT count(*) FROM (SELECT order_id FROM order_items GROUP BY 1 HAVING count(*)>1
               INTERSECT SELECT order_id FROM payments GROUP BY 1 HAVING count(*)>1) t'],
        ['15', 'равенство сумм не определяет исход попыток', '2',
         $q$SELECT count(DISTINCT order_id) FROM (SELECT order_id,amount FROM payments
             GROUP BY 1,2 HAVING bool_or(payment_status='failed') AND bool_or(payment_status='captured')) t$q$],
        ['15', 'сумма запроса на возврат не означает завершенный возврат', '2',
         $q$SELECT count(DISTINCT order_id) FROM returns JOIN order_items USING (order_item_id)
             WHERE refund_amount>0 AND processed_at IS NULL$q$],
        -- 15.08: проверяем реальную когорту и допустимые документы после фильтрации.
        ['15', 'заказы ровно на контрольной отсечке входят только в базовый срез', '2',
         $q$SELECT count(*) FROM orders WHERE created_at='2024-04-11 00:00+00'$q$],
        ['15', 'ничья за последний статус заказа до базовой отсечки', '2',
         $q$WITH events AS (
                SELECT order_id,h.order_status,changed_at,max(changed_at) OVER (PARTITION BY order_id) last_at
                FROM orders o JOIN order_status_history h USING(order_id)
                WHERE created_at>='2024-02-01 00:00+00' AND changed_at>=created_at AND changed_at<'2024-05-01 00:00+00'
             )
             SELECT count(*) FROM (SELECT order_id FROM events WHERE changed_at=last_at
                 GROUP BY 1 HAVING count(DISTINCT order_status)>1) t$q$],
        ['15', 'две валюты с положительными захватами в одних и тех же месяцах заказов', '2',
         $q$SELECT count(*) FROM (
                SELECT date_trunc('month',created_at AT TIME ZONE 'UTC') FROM orders JOIN payments USING(order_id)
                WHERE created_at>='2024-02-01 00:00+00' AND captured_at>=created_at AND captured_at<'2024-05-01 00:00+00'
                  AND payment_status IN ('captured','partially_refunded') AND amount>0
                GROUP BY 1 HAVING count(DISTINCT currency_code)>1) t$q$],
        ['15', 'две допустимые оплаты одинаковой суммы в одном заказе', '2',
         $q$SELECT count(DISTINCT order_id) FROM (
                SELECT order_id,amount FROM orders JOIN payments USING(order_id)
                WHERE created_at>='2024-02-01 00:00+00' AND captured_at>=created_at AND captured_at<'2024-05-01 00:00+00'
                  AND payment_status IN ('captured','partially_refunded') AND amount>0
                GROUP BY 1,2 HAVING count(*)>1) t$q$],
        ['15', 'заказы USD для проверки взаимно компенсирующих ошибок захвата', '2',
         $q$SELECT count(DISTINCT order_id) FROM orders JOIN payments USING(order_id)
             WHERE currency_code='USD' AND created_at>='2024-02-01 00:00+00'
               AND payment_status IN ('captured','partially_refunded') AND amount>0
               AND captured_at>=created_at AND captured_at<'2024-05-01 00:00+00'$q$],
        ['15', 'заказы без истории к базовой отсечке', '2',
         $q$SELECT count(*) FROM orders o WHERE created_at>='2024-02-01 00:00+00'
               AND created_at<'2024-05-01 00:00+00' AND NOT EXISTS (
                 SELECT FROM order_status_history h WHERE h.order_id=o.order_id
                 AND h.changed_at>=o.created_at AND h.changed_at<'2024-05-01 00:00+00')$q$],
        ['15', 'попытки с допустимым статусом и неизвестным временем захвата у разных заказов', '2',
         $q$SELECT count(DISTINCT order_id) FROM orders JOIN payments USING(order_id)
             WHERE created_at>='2024-02-01 00:00+00' AND created_at<'2024-05-01 00:00+00'
               AND payment_status IN ('captured','partially_refunded') AND captured_at IS NULL$q$],
        ['15', 'в месячном отчете встречаются оба вида пропущенных измерений', '2',
         $q$SELECT least(count(*) FILTER (WHERE shipping_address_id IS NULL),
                         count(*) FILTER (WHERE discount_id IS NULL))
              FROM orders WHERE created_at>='2024-02-01 00:00+00' AND created_at<'2024-05-01 00:00+00'$q$],
        ['15', 'продажи разных товаров без варианта', '2',
         $q$SELECT count(DISTINCT product_id) FROM order_items JOIN orders USING(order_id)
             WHERE created_at>='2024-02-01 00:00+00' AND created_at<'2024-05-01 00:00+00'
               AND variant_id IS NULL$q$],
        ['15', 'история прайса: без цены и с несколькими версиями к моменту заказа', '2',
         $q$WITH offers AS (
               SELECT i.product_id, (SELECT count(*) FROM price_history p
                   WHERE p.product_id=i.product_id AND p.valid_from<=o.created_at) AS n
               FROM order_items i JOIN orders o USING(order_id)
               WHERE o.created_at>='2024-02-01 00:00+00' AND o.created_at<'2024-05-01 00:00+00')
             SELECT least(count(DISTINCT product_id) FILTER (WHERE n=0),
                          count(DISTINCT product_id) FILTER (WHERE n>1)) FROM offers$q$],
        ['15', 'скидка на строку из нескольких единиц влияет на базовый номинал', '2',
         $q$SELECT count(DISTINCT order_id) FROM order_items JOIN orders USING(order_id)
             WHERE created_at>='2024-02-01 00:00+00' AND created_at<'2024-05-01 00:00+00'
               AND quantity>1 AND line_discount>0$q$],
        ['15', 'разные пользователи добавили один товар в избранное до отсечки', '2',
         $q$SELECT count(*) FROM (SELECT product_id FROM wishlist_items
              WHERE added_at<'2024-05-01 00:00+00' GROUP BY 1 HAVING count(DISTINCT user_id)>1) t$q$],
        ['15', 'у товара несколько активных поставщиков и несколько отзывов до отсечки', '2',
         $q$SELECT count(*) FROM (
               SELECT product_id FROM product_suppliers JOIN suppliers USING(supplier_id)
                WHERE is_active GROUP BY 1 HAVING count(*)>1
               INTERSECT
               SELECT product_id FROM product_reviews
                WHERE created_at<'2024-05-01 00:00+00' GROUP BY 1 HAVING count(*)>1) t$q$]
    ];
    i int;
    got int;
    seen int := 0;
    shortfall text := '';
    target text := current_setting('coverage.module');
BEGIN
    FOR i IN 1 .. array_length(checks, 1) LOOP
        CONTINUE WHEN target <> 'all' AND checks[i][1] <> target;
        seen := seen + 1;
        EXECUTE checks[i][4] INTO got;
        IF got IS NULL OR got < checks[i][3]::int THEN
            shortfall := shortfall || format(E'\n  [модуль %s] %s: есть %s, требуется %s',
                checks[i][1], checks[i][2], got, checks[i][3]);
        END IF;
    END LOOP;

    IF seen = 0 THEN
        RAISE EXCEPTION 'Для модуля % не заведено ни одной метрики покрытия. Тема не может считаться обеспеченной данными, пока требования к стенду не выражены проверкой.', target;
    END IF;
    IF shortfall <> '' THEN
        RAISE EXCEPTION 'Слепые зоны датасета — ошибка в этих правилах останется невидимой:%', shortfall;
    END IF;
    RAISE NOTICE 'Различающая мощность (%): % правил, все покрыты.', target, seen;
END $$;
