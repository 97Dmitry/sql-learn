-- Сверка числовых утверждений лекций с фактическим содержимым учебной БД.
--
-- Зачем: лекции и выжимки называют конкретные числа ("18 товаров", "7 городов",
-- "17 строк истории цен", "6 строк вместо 5 из-за WITH TIES"). Любое изменение
-- db/init/*.sql делает часть из них неверными, и обнаруживает это обычно ученик
-- на практике. Этот файл превращает расширение датасета из рискованной операции
-- в механическую: сначала падают проверки, потом правятся тексты.
--
-- Каждая строка ниже — утверждение из конкретного файла лекции. При добавлении
-- нового числового примера в лекцию добавляется строка сюда.
--
-- Запуск: scripts/check-course.sh

\set ON_ERROR_STOP on
SET search_path TO academy, public;

DO $$
DECLARE
    checks text[][] := ARRAY[
        ['15.07: таблицы, первичные и внешние ключи перед переносом',
         'SELECT ARRAY[(SELECT count(*) FROM pg_tables WHERE schemaname = ''academy''),
                       count(*) FILTER (WHERE contype = ''p''), count(*) FILTER (WHERE contype = ''f'')]
          FROM pg_constraint WHERE connamespace = ''academy''::regnamespace', '{17,17,21}'],
        ['04.01: разные ключи, известные значения и строки',
         'SELECT ARRAY[count(DISTINCT x), count(x), count(*)] FROM (VALUES (7),(7),(9),(NULL)) v(x)', '{2,3,4}'],
        -- 12.03: проверяем логические кратности. План и размер памяти могут меняться.
        ['02-joins: два результата трёх зависимых поисков, три строки с внешней',
         'SELECT ARRAY[count(t.order_id), count(*)] FROM users u LEFT JOIN LATERAL
              (SELECT order_id FROM orders WHERE user_id=u.user_id ORDER BY created_at DESC, order_id DESC LIMIT 1) t
              ON true WHERE u.user_id<=3', '{2,3}'],
        ['03-order: заказы до свёртки и группы до фильтра по количеству',
         'SELECT ARRAY[count(*), count(DISTINCT user_id)] FROM orders WHERE user_id<=5', '{14,4}'],
        ['03-order: несколько уровней группировки',
         'SELECT count(*) FROM (SELECT user_id FROM orders GROUP BY GROUPING SETS ((user_id), ())) t', '14'],
        ['04-join-order: два возможных промежуточных потока и итог',
         'SELECT ARRAY[(SELECT count(*) FROM orders JOIN users USING(user_id) WHERE user_id<=2),
                       (SELECT count(*) FROM orders JOIN order_items USING(order_id)),
                       (SELECT count(*) FROM orders JOIN order_items USING(order_id) JOIN users USING(user_id) WHERE user_id<=2)]',
         '{10,40,12}'],
        ['06-set-plans: число строк рекурсии и порядок результата',
         'WITH RECURSIVE path(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM path WHERE i<4)
          SELECT array_agg(i ORDER BY i DESC) FROM path', '{4,3,2,1}'],
        -- 01.06: граница позиции и состав победителей.
        ['01.06/02-with-ties: top-5 с WITH TIES включает четыре товара по 320.00',
         'SELECT array_agg(product_id ORDER BY price DESC, product_id) FROM
              (SELECT product_id, price FROM products WHERE NOT is_archived ORDER BY price DESC FETCH FIRST 5 ROWS WITH TIES) t', '{2,1,7,10,12,17}'],
        ['01.06/02-with-ties: разрешение ничьей по product_id оставляет пять строк',
         'SELECT array_agg(product_id ORDER BY price DESC, product_id) FROM
              (SELECT product_id, price FROM products WHERE NOT is_archived ORDER BY price DESC, product_id FETCH FIRST 5 ROWS WITH TIES) t', '{2,1,7,10,12}'],
        ['01.06/02-with-ties: is_archived не разрывает ничью, снова 6 строк',
         'SELECT count(*) FROM (SELECT product_id FROM products ORDER BY price DESC, is_archived FETCH FIRST 5 ROWS WITH TIES) t', '6'],
        ['01.06/02-with-ties: четыре товара с ценой 320.00',
         'SELECT count(*) FROM products WHERE price = 320.00', '4'],
        ['01.05/01-order-by: архивные первыми, затем по коду',
         'SELECT array_agg(product_id ORDER BY is_archived DESC, product_id) FROM
              (SELECT product_id, is_archived FROM products ORDER BY is_archived DESC, product_id LIMIT 3) t', '{4,8,11}'],
        ['01.05/01-order-by и 01.07/02-distinct: три товара без рейтинга',
         'SELECT count(*) FROM products WHERE rating IS NULL', '3'],
        ['01.02/02-compound: rating > 4',
         'SELECT count(*) FROM products WHERE rating > 4', '13'],
        ['01.02/02-compound: NOT (rating > 4) дает 2, а не 5',
         'SELECT count(*) FROM products WHERE NOT (rating > 4)', '2'],
        ['01.02/02-compound: rating <> 4.90',
         'SELECT count(*) FROM products WHERE rating <> 4.90', '13'],
        ['01.02/02-compound: rating IS DISTINCT FROM 4.90',
         'SELECT count(*) FROM products WHERE rating IS DISTINCT FROM 4.90', '16'],
        ['01.02/02-compound: OR-группа без скобок дает 5 строк',
         'SELECT count(*) FROM users WHERE birth_date IS NULL OR loyalty_points = 0 AND is_active', '5'],
        ['01.02/02-compound: OR-группа в скобках дает 4 строки',
         'SELECT count(*) FROM users WHERE (birth_date IS NULL OR loyalty_points = 0) AND is_active', '4'],

        -- 01.04/01-bounds: порядок границ и NOT BETWEEN при NULL.
        ['01.04/01-bounds: price BETWEEN 20 AND 320 — 13 товаров',
         'SELECT count(*) FROM products WHERE price BETWEEN 20 AND 320', '13'],
        ['01.04/01-bounds: перевернутые границы дают пустой результат без ошибки',
         'SELECT count(*) FROM products WHERE price BETWEEN 320 AND 20', '0'],
        ['01.04/01-bounds: SYMMETRIC восстанавливает те же 13 товаров',
         'SELECT count(*) FROM products WHERE price BETWEEN SYMMETRIC 320 AND 20', '13'],
        ['01.04/01-bounds: rating BETWEEN 4 AND 5 — 13 товаров',
         'SELECT count(*) FROM products WHERE rating BETWEEN 4 AND 5', '13'],
        ['01.04/01-bounds: NOT BETWEEN дает 2, а не 5 — NULL не дополняет выборку',
         'SELECT count(*) FROM products WHERE rating NOT BETWEEN 4 AND 5', '2'],

        -- 01.04/02-periods: граница из date зависит от часового пояса сессии.
        -- Границы записаны явными моментами, а не через DATE-литерал: проверка обязана
        -- давать один и тот же ответ независимо от TimeZone того, кто ее запускает.
        -- Первые две строки — это ровно те два числа, что стоят в таблице лекции.
        ['01.04/02-periods: март по границам UTC — 17 заказов',
         'SELECT count(*) FROM orders WHERE created_at >= TIMESTAMPTZ ''2024-03-01 00:00:00+00'' AND created_at < TIMESTAMPTZ ''2024-04-01 00:00:00+00''', '17'],
        ['01.04/02-periods: март по границам -10 — 18 заказов',
         'SELECT count(*) FROM orders WHERE created_at >= TIMESTAMPTZ ''2024-03-01 00:00:00-10'' AND created_at < TIMESTAMPTZ ''2024-04-01 00:00:00-10''', '18'],
        ['01.04/02-periods: при переходе UTC → Гонолулу из марта выбывает 23, добавляются 14 и 29',
         $q$SELECT array_agg(order_id ORDER BY created_at) FROM orders
             WHERE (created_at >= '2024-03-01 00:00+00' AND created_at < '2024-03-01 00:00-10')
                OR (created_at >= '2024-04-01 00:00+00' AND created_at < '2024-04-01 00:00-10')$q$, '{23,29,14}'],
        ['01.04/02-periods: заказ 14 стоит ровно на зазоре между зонами',
         'SELECT count(*) FROM orders WHERE order_id = 14 AND created_at = TIMESTAMPTZ ''2024-04-01 07:20:00+00''', '1'],
        ['01.04/02-periods: в academy 21 колонка timestamptz',
         'SELECT count(*) FROM information_schema.columns WHERE table_schema = ''academy'' AND data_type = ''timestamp with time zone''', '21'],
        ['01.04/02-periods: в academy 2 колонки date',
         'SELECT count(*) FROM information_schema.columns WHERE table_schema = ''academy'' AND data_type = ''date''', '2'],
        ['01.04/02-periods: в academy нет timestamp без часового пояса',
         'SELECT count(*) FROM information_schema.columns WHERE table_schema = ''academy'' AND data_type = ''timestamp without time zone''', '0'],
        -- урок 01.07
        ['01-duplicates / 02-distinct: в products 18 строк',
         'SELECT count(*) FROM products', '18'],
        ['01-duplicates: 17 уникальных product_name',
         'SELECT count(*) FROM (SELECT DISTINCT product_name FROM products) t', '17'],
        ['02-distinct: пара (product_name, price) дает 17 строк',
         'SELECT count(*) FROM (SELECT DISTINCT product_name, price FROM products) t', '17'],
        ['01-duplicates: в addresses 18 строк',
         'SELECT count(*) FROM addresses', '18'],
        ['01-duplicates / 02-distinct: 7 уникальных городов',
         'SELECT count(*) FROM (SELECT DISTINCT city FROM addresses) t', '7'],
        ['02-distinct: 7 городов при явном сравнении и сортировке по C',
         'SELECT count(*) FROM (SELECT DISTINCT city COLLATE "C" AS place FROM addresses ORDER BY place) t', '7'],
        ['01-duplicates: пара (city, postal_code) не дедуплицирует ничего',
         'SELECT count(*) FROM (SELECT DISTINCT city, postal_code FROM addresses) t', '18'],
        ['02-distinct: 15 пользователей стенда',
         'SELECT count(*) FROM users', '15'],
        ['02-distinct: все email дают один домен после нормализации',
         'SELECT count(*) FROM (SELECT DISTINCT lower(split_part(email, ''@'', 2)) FROM users) t', '1'],
        ['02-distinct: CASE-бакеты сворачивают 18 товаров в 3 значения',
         'SELECT count(*) FROM (SELECT DISTINCT CASE WHEN price >= 300 THEN ''premium'' WHEN price >= 80 THEN ''mid'' ELSE ''entry'' END FROM products) t', '3'],
        ['02-distinct: 9 рейтингов плюс одна строка NULL',
         'SELECT count(*) FROM (SELECT DISTINCT rating FROM products) t', '10'],
        ['03-distinct-on: в price_history 17 строк',
         'SELECT count(*) FROM price_history', '17'],
        ['03-distinct-on: история цен ведется для 8 товаров',
         'SELECT count(DISTINCT product_id) FROM price_history', '8'],
        ['04-is-distinct-from: 8 категорий плюс NULL-группа',
         'SELECT count(*) FROM (SELECT DISTINCT category_id FROM products) t', '9'],
        ['04-is-distinct-from: <> 3 убирает и категорию 3, и NULL-группу',
         'SELECT count(*) FROM (SELECT DISTINCT category_id FROM products WHERE category_id <> 3) t', '7'],
        ['04-is-distinct-from: IS DISTINCT FROM 3 убирает только категорию 3',
         'SELECT count(*) FROM (SELECT DISTINCT category_id FROM products WHERE category_id IS DISTINCT FROM 3) t', '8'],
        ['04-is-distinct-from: NOT IN (1, 2) дает 7 значений',
         'SELECT count(*) FROM (SELECT DISTINCT category_id FROM products WHERE category_id NOT IN (1, 2)) t', '7'],
        ['04-is-distinct-from: NOT IN со скрытым NULL обнуляет результат',
         'SELECT count(*) FROM (SELECT DISTINCT category_id FROM products WHERE category_id NOT IN (1, 2, NULL)) t', '0'],
        -- Число 7 выше держится на том, что категории 1 в products нет: иначе
        -- читатель посчитает 9 - 2 - NULL = 6 и решит, что ошибся он. Лекция это
        -- оговаривает, а проверка следит, чтобы оговорка не разошлась с данными.
        ['04-is-distinct-from: категории 1 в products нет — от этого зависит счет',
         'SELECT count(*) FROM products WHERE category_id = 1', '0'],

        -- Примеры, которые до сплошной сверки 2026-08-25 не были защищены ничем.
        ['01-duplicates: пара (product_name, sku) не дедуплицирует ничего',
         'SELECT count(*) FROM (SELECT DISTINCT product_name, sku FROM products) t', '18'],
        ['01-duplicates: sku двух Orbit Mouse',
         'SELECT string_agg(sku, '' / '' ORDER BY product_id) FROM products WHERE product_id IN (3, 4)', 'ACC-200 / ACC-201'],
        ['01-duplicates: повтор колонки (city, city) кардинальность не меняет',
         'SELECT count(*) FROM (SELECT DISTINCT city, city FROM addresses) t', '7'],
        ['02-distinct: DISTINCT (city), postal_code дедуплицирует по паре — 18 строк',
         'SELECT count(*) FROM (SELECT DISTINCT (city), postal_code FROM addresses) t', '18'],
        ['02-distinct: метка city (country_code) дает 7 значений',
         'SELECT count(*) FROM (SELECT DISTINCT city || '' ('' || country_code || '')'' FROM addresses) t', '7'],
        ['03-distinct-on: ключ вне SELECT-списка — по-прежнему 8 строк',
         'SELECT count(*) FROM (SELECT DISTINCT ON (product_id) valid_from, price FROM price_history ORDER BY product_id, valid_from DESC, price_history_id DESC) t', '8'],

        -- Блоки выдачи в лекциях: не «сколько строк», а какие именно. Они врут
        -- так же тихо, как числа, и до этой сверки не проверялись.
        ['03-distinct-on: ничья price_history у товара 10 — записи 10 и 16',
         'SELECT string_agg(price_history_id || '':'' || price, '' '' ORDER BY price_history_id) FROM price_history WHERE product_id = 10 AND valid_from = TIMESTAMPTZ ''2024-03-19 18:00:00+00''', '10:320.00 16:315.00'],
        ['03-distinct-on: ничья price_history у товара 12 — записи 12 и 17',
         'SELECT string_agg(price_history_id || '':'' || price, '' '' ORDER BY price_history_id) FROM price_history WHERE product_id = 12 AND valid_from = TIMESTAMPTZ ''2024-03-19 18:00:00+00''', '12:320.00 17:325.00'],
        ['03-distinct-on: рейтинг ViewMax 24',
         'SELECT rating FROM products WHERE product_id = 11 AND price = 199.00', '4.55'],
        ['02-distinct: цена обоих Orbit Mouse',
         'SELECT count(*) FROM products WHERE product_name = ''Orbit Mouse'' AND price = 20.00', '2'],
        ['03-distinct-on: у пользователя 12 два неосновных адреса с равным created_at',
         'SELECT count(DISTINCT created_at) || ''/'' || count(*) || ''/'' || count(*) FILTER (WHERE NOT is_primary) FROM addresses WHERE user_id = 12', '1/2/2'],
        ['03-distinct-on: состав адресов пользователя 12',
         'SELECT string_agg(address_id || '':'' || city, '' '' ORDER BY address_id) FROM addresses WHERE user_id = 12', '17:Omsk 18:Tyumen'],
        ['03-distinct-on: две попытки оплаты заказа 11, у failed нет paid_at',
         'SELECT string_agg(payment_id || '':'' || payment_status || '':'' || (paid_at IS NULL)::text, '' '' ORDER BY payment_id) FROM payments WHERE order_id = 11', '10:failed:true 11:captured:false'],
        ['03-distinct-on: у одного Orbit Mouse рейтинга нет',
         'SELECT string_agg(product_id || '':'' || coalesce(rating::text, ''—''), '' '' ORDER BY product_id) FROM products WHERE product_name = ''Orbit Mouse''', '3:4.10 4:—']
    ];
    i int;
    got text;
BEGIN
    FOR i IN 1 .. array_length(checks, 1) LOOP
        EXECUTE checks[i][2] INTO got;
        IF got IS DISTINCT FROM checks[i][3] THEN
            RAISE EXCEPTION 'Число в лекции разошлось с данными. %: ожидалось %, получено %',
                checks[i][1], checks[i][3], got;
        END IF;
    END LOOP;
    RAISE NOTICE 'Числовые примеры лекций: проверено % утверждений.', array_length(checks, 1);
END $$;
