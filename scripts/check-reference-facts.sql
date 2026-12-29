-- Проверка утверждений справочных карточек course/reference/ на живом стенде.
--
-- Зачем: карточки фиксируют поведение PostgreSQL таблицами и однострочными правилами.
-- Такие утверждения протухают тихо — при смене мажорной версии, collation базы или
-- настроек стенда. Этот файл превращает их в падающую проверку.
--
-- Запуск: scripts/check-reference-facts.sh
-- Каждое расхождение поднимает исключение с указанием карточки и раздела.

\set ON_ERROR_STOP on
SET search_path TO academy, public;

DO $$
BEGIN
    SET LOCAL DateStyle = 'ISO, MDY';
    IF concat_ws(', ', 'D', NULL, 'E') IS DISTINCT FROM 'D, E'
       OR concat_ws(', ', 'D', '', 'E') IS DISTINCT FROM 'D, , E'
       OR current_setting('DateStyle') IS DISTINCT FROM 'ISO, MDY'
       OR DATE '2024-11-30'::text IS DISTINCT FROM '2024-11-30' THEN
        RAISE EXCEPTION 'query-shape.md#подпись-в-результате: разделители, пропуски или формат даты';
    END IF;
END $$;

-- Разные уровни округления, рамка накопления и открытый конец периода.
DO $$
BEGIN
    IF NOT (SELECT sum(round(x,2)) = 0.02 AND round(sum(x),2) = 0.01
            FROM (VALUES (0.005::numeric),(0.005)) AS v(x)) THEN
        RAISE EXCEPTION 'module-04.md#урок-01: округление строк и итога';
    END IF;
    IF (SELECT h FROM (SELECT n, array_agg(x) OVER (ORDER BY n ROWS UNBOUNDED PRECEDING) h
                       FROM (VALUES (1,2),(2,NULL),(3,2)) v(n,x)) t WHERE n=2)
           IS DISTINCT FROM ARRAY[2,NULL] THEN
        RAISE EXCEPTION 'module-07.md#урок-03: префикс с NULL';
    END IF;
    BEGIN
        PERFORM array_agg(i ORDER BY i) OVER () FROM (VALUES (1)) v(i);
        RAISE EXCEPTION 'module-07.md#урок-03: ожидался отказ от ORDER BY внутри оконного агрегата';
    EXCEPTION WHEN feature_not_supported THEN NULL;
    END;
    IF NOT (SELECT bool_and((r @> 3) = (lo = 3) AND upper_inf(r) = (lo = 3))
            FROM (SELECT lo, int4range(lo,lead(lo) OVER (ORDER BY lo),'[)') r
                  FROM (VALUES (1),(3)) v(lo)) t) THEN
        RAISE EXCEPTION 'module-07.md#урок-04: граница принадлежит только следующему периоду';
    END IF;
END $$;

-- 04.06, 05.04, 08.02: разные причины отсутствия значения и момент выбора строки.
DO $$
BEGIN
    IF (SELECT range_agg(NULL::int4range)) IS NOT NULL
       OR (SELECT range_agg('empty'::int4range)) IS DISTINCT FROM '{}'::int4multirange THEN
        RAISE EXCEPTION 'module-04.md#урок-06: неизвестное и пустое покрытие';
    END IF;
    IF NOT (WITH r(k,rev,pos) AS (VALUES (1,1,5),(1,2,50)),
                 early AS (SELECT DISTINCT ON (k) k FROM r WHERE pos<10 ORDER BY k,rev DESC),
                 latest AS (SELECT DISTINCT ON (k) k,pos FROM r ORDER BY k,rev DESC)
            SELECT EXISTS(SELECT FROM early) AND NOT EXISTS(SELECT FROM latest WHERE pos<10)) THEN
        RAISE EXCEPTION 'module-05.md#урок-04: отбор кандидатов и фильтр выбранной версии';
    END IF;
    IF jsonb_set_lax('{}','{k}',NULL) IS DISTINCT FROM '{"k":null}'::jsonb
       OR jsonb_set_lax('{"k":0}','{k}',NULL,true,'delete_key') IS DISTINCT FROM '{}'::jsonb
       OR jsonb_set_lax('{}','{k}','0'::jsonb,true,'delete_key') IS DISTINCT FROM '{"k":0}'::jsonb
       OR jsonb_set_lax('{}','{k}','null'::jsonb,true,'delete_key') IS DISTINCT FROM '{"k":null}'::jsonb
       OR jsonb_set_lax('{"k":0}','{k}',NULL,true,'return_target') IS DISTINCT FROM '{"k":0}'::jsonb THEN
        RAISE EXCEPTION 'module-08.md#урок-02: обработка SQL-NULL при записи JSON';
    END IF;
END $$;

-- 08.01, 09.01: присвоение проверяется отдельно в check-lecture-labs.py.
DO $$
BEGIN
    IF 'дома'::varchar(3) <> 'дом' OR (-0.004)::numeric(4,2) <> 0
       OR NOT ('NaN'::numeric(4,2) >= 0) OR 'NaN'::numeric(4,2) BETWEEN 0 AND 99.99 THEN
        RAISE EXCEPTION '08.01, 09.01: приведение, округление и верхняя граница';
    END IF;
    BEGIN
        PERFORM 99.995::numeric(4,2);
        RAISE EXCEPTION '08.01: ожидалось переполнение после округления';
    EXCEPTION WHEN numeric_value_out_of_range THEN NULL;
    END;
END $$;

-- 11.03: направление обоих ключей меняется совместно. План от размера таблицы не фиксируем.
DO $$
BEGIN
    IF (SELECT array_agg(order_id ORDER BY created_at DESC, order_id DESC)
        FROM orders WHERE user_id=8 AND created_at < timestamptz '2024-04-01 00:00+00')
        [1:2] IS DISTINCT FROM ARRAY[28,27]::bigint[] THEN
        RAISE EXCEPTION '11.03: две последние строки на границе выбора';
    END IF;
END $$;

-- 12.03: различаем неизвестность из-за каждой из сторон и пустой вход.
DO $$
BEGIN
    IF (3 NOT IN (1,2,NULL)) IS NOT NULL
       OR (3 NOT IN (1,2)) IS NOT TRUE
       OR (NULL::int NOT IN (1,2)) IS NOT NULL
       OR (NULL::int NOT IN (SELECT 1 WHERE false)) IS NOT TRUE THEN
        RAISE EXCEPTION '12.03: NOT IN при NULL слева, справа или пустом подзапросе';
    END IF;
END $$;

-- Модель сопоставления позиций одной истории. Сами паузы и ветвление проверяет L4.
DO $$
DECLARE
    boundary pg_lsn := '0/3000180';
BEGIN
    IF (SELECT array_agg(id ORDER BY id) FROM (VALUES
        (1,'0/3000180'::pg_lsn,'0/3000000'::pg_lsn),
        (2,'0/3000180','0/3000180'),
        (3,'0/3000180',NULL),
        (4,'0/3000000','0/3000000')
    ) s(id,received,replayed)
    WHERE received >= boundary AND replayed < boundary) IS DISTINCT FROM ARRAY[1] THEN
        RAISE EXCEPTION '15.03: отличай приём до рубежа от применения и неизвестной позиции';
    END IF;
    IF (NULL::pg_lsn >= boundary) IS NOT NULL
       OR NOT ('1/0'::pg_lsn > '0/FFFFFFFF'::pg_lsn) THEN
        RAISE EXCEPTION '15.04: сравнивай позиции как pg_lsn одной истории';
    END IF;
END $$;

-- 15.02, 15.07: никаких обращений к nextval и зависимости от конкретных OID.
DO $$
BEGIN
    IF pg_get_serial_sequence('academy.products','product_id') IS NULL
       OR pg_get_serial_sequence('academy.products','rating') IS NOT NULL THEN
        RAISE EXCEPTION '15.02: связь столбца с последовательностью';
    END IF;
    IF NOT (SELECT count(*) = 2 AND count(DISTINCT atttypid) = 1 AND count(DISTINCT atttypmod) = 2
            FROM pg_attribute WHERE attrelid = 'academy.products'::regclass
            AND NOT attisdropped AND attname IN ('price','rating')) THEN
        RAISE EXCEPTION '15.07: один тип с разными модификаторами';
    END IF;
END $$;

-- 14.02: не закрепляем способ подключения разработчика к серверу.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM pg_catalog.pg_stat_ssl
        WHERE pid = pg_backend_pid()
          AND ((ssl IS FALSE AND version IS NULL AND cipher IS NULL)
            OR (ssl IS TRUE AND version IS NOT NULL AND cipher IS NOT NULL))
    ) THEN
        RAISE EXCEPTION 'module-14.md#урок-02: не виден собственный сеанс или расходятся сведения TLS';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- ordering.md :: Порядок значений внутри типа
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT (false < true) THEN
        RAISE EXCEPTION 'ordering.md#порядок-значений-внутри-типа: нарушено FALSE < TRUE';
    END IF;
END $$;

-- ordering.md :: NULL в сортировке (умолчания ASC/DESC)
DO $$
DECLARE first_asc numeric; first_desc numeric;
BEGIN
    SELECT rating INTO first_asc  FROM products ORDER BY rating      LIMIT 1;
    SELECT rating INTO first_desc FROM products ORDER BY rating DESC LIMIT 1;

    IF first_asc IS NULL THEN
        RAISE EXCEPTION 'ordering.md#null-в-сортировке: ASC должен давать NULLS LAST';
    END IF;
    IF first_desc IS NOT NULL THEN
        RAISE EXCEPTION 'ordering.md#null-в-сортировке: DESC должен давать NULLS FIRST';
    END IF;
END $$;

-- ordering.md :: Текст и collation
DO $$
DECLARE db_collation text;
BEGIN
    SELECT datcollate INTO db_collation FROM pg_database WHERE datname = current_database();
    IF db_collation <> 'en_US.utf8' THEN
        RAISE EXCEPTION 'ordering.md#текст-и-collation: карточка описывает en_US.utf8, у базы %', db_collation;
    END IF;

    IF NOT ('apple' < 'Apple') THEN
        RAISE EXCEPTION 'ordering.md#текст-и-collation: в en_US.utf8 строчная ожидается перед заглавной';
    END IF;
    IF NOT ('Apple' COLLATE "C" < 'apple' COLLATE "C") THEN
        RAISE EXCEPTION 'ordering.md#текст-и-collation: в C-collation заглавная ожидается перед строчной';
    END IF;

    IF NOT ('ab'::char(3) = 'ab '::char(3)) THEN
        RAISE EXCEPTION 'ordering.md#текст-и-collation: char(n) обязан игнорировать хвостовые пробелы';
    END IF;
    IF 'ab'::text = 'ab '::text THEN
        RAISE EXCEPTION 'ordering.md#текст-и-collation: text не должен игнорировать хвостовые пробелы';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- null-semantics.md :: Что такое NULL
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF (NULL = NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'null-semantics.md#что-такое-null: NULL = NULL обязан давать UNKNOWN';
    END IF;
    IF NOT (NULL IS NOT DISTINCT FROM NULL) THEN
        RAISE EXCEPTION 'null-semantics.md#что-такое-null: IS NOT DISTINCT FROM обязан давать TRUE';
    END IF;
END $$;

-- null-semantics.md :: Трехзначная логика
DO $$
BEGIN
    IF (false AND NULL) IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'null-semantics.md#трехзначная-логика: FALSE AND UNKNOWN обязан давать FALSE';
    END IF;
    IF (true OR NULL) IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'null-semantics.md#трехзначная-логика: TRUE OR UNKNOWN обязан давать TRUE';
    END IF;
    IF (true AND NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'null-semantics.md#трехзначная-логика: TRUE AND UNKNOWN обязан оставаться UNKNOWN';
    END IF;
    IF (NOT NULL::boolean) IS NOT NULL THEN
        RAISE EXCEPTION 'null-semantics.md#трехзначная-логика: NOT UNKNOWN обязан оставаться UNKNOWN';
    END IF;
    IF (NULL::boolean IS NOT TRUE) IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'predicates.md#булевы-колонки: NULL IS NOT TRUE обязан давать TRUE';
    END IF;
END $$;

-- null-semantics.md :: Отрицание не дополняет выборку
DO $$
DECLARE total int; positive int; negated int; distinct_from int;
BEGIN
    SELECT count(*) INTO total          FROM products;
    SELECT count(*) INTO positive       FROM products WHERE rating > 4;
    SELECT count(*) INTO negated        FROM products WHERE NOT (rating > 4);
    SELECT count(*) INTO distinct_from  FROM products WHERE rating IS DISTINCT FROM 4.90;

    IF positive + negated >= total THEN
        RAISE EXCEPTION 'null-semantics.md#отрицание-не-дополняет-выборку: предикат и его отрицание не должны покрывать таблицу';
    END IF;
    IF distinct_from <= (SELECT count(*) FROM products WHERE rating <> 4.90) THEN
        RAISE EXCEPTION 'null-semantics.md#отрицание-не-дополняет-выборку: IS DISTINCT FROM обязан сохранять NULL-строки';
    END IF;
    IF (SELECT count(*) FROM products WHERE category_id NOT IN (2, NULL)) <> 0 THEN
        RAISE EXCEPTION 'null-semantics.md#отрицание-не-дополняет-выборку: NOT IN со скрытым NULL обязан давать пустой результат';
    END IF;
END $$;

-- null-semantics.md :: NULL в вычисляемых колонках
DO $$
BEGIN
    IF ('a' || NULL || 'b') IS NOT NULL THEN
        RAISE EXCEPTION 'null-semantics.md#null-в-вычисляемых-колонках: оператор || обязан быть строгим';
    END IF;
    IF concat('a', NULL, 'b') <> 'ab' THEN
        RAISE EXCEPTION 'null-semantics.md#null-в-вычисляемых-колонках: concat() обязан игнорировать NULL';
    END IF;
    IF (CASE WHEN false THEN 1 END) IS NOT NULL THEN
        RAISE EXCEPTION 'query-shape.md#case: CASE без ELSE обязан давать NULL';
    END IF;
END $$;

-- null-semantics.md :: NULL при дедупликации
DO $$
BEGIN
    IF (SELECT count(*) FROM (SELECT DISTINCT rating FROM products WHERE rating IS NULL) t) <> 1 THEN
        RAISE EXCEPTION 'null-semantics.md#null-при-дедупликации-и-сортировке: несколько NULL обязаны схлопываться в одну строку';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- predicates.md :: Приоритет операторов и диапазоны
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT (true OR false AND false) THEN
        RAISE EXCEPTION 'predicates.md#приоритет-операторов: AND обязан связывать сильнее OR';
    END IF;
    IF (SELECT count(*) FROM products WHERE price BETWEEN 15 AND 320)
       <> (SELECT count(*) FROM products WHERE price >= 15 AND price <= 320) THEN
        RAISE EXCEPTION 'predicates.md#диапазоны: BETWEEN обязан включать обе границы';
    END IF;
    -- Порядок границ. Перевернутый диапазон обязан быть пустым, а не «догадаться»
    -- о намерении: на этом строится ловушка, когда границы приходят из переменных.
    IF (SELECT count(*) FROM products WHERE price BETWEEN 320 AND 20) <> 0 THEN
        RAISE EXCEPTION 'predicates.md#диапазоны: перевернутые границы обязаны давать пустой результат';
    END IF;
    IF (SELECT count(*) FROM products WHERE price BETWEEN SYMMETRIC 320 AND 20)
       <> (SELECT count(*) FROM products WHERE price BETWEEN 20 AND 320) THEN
        RAISE EXCEPTION 'predicates.md#диапазоны: SYMMETRIC обязан сортировать границы сам';
    END IF;
    -- NOT BETWEEN не дополняет выборку до таблицы: строки с NULL выпадают из обеих половин.
    IF (SELECT count(*) FROM products WHERE rating BETWEEN 4 AND 5)
     + (SELECT count(*) FROM products WHERE rating NOT BETWEEN 4 AND 5)
       >= (SELECT count(*) FROM products) THEN
        RAISE EXCEPTION 'predicates.md#диапазоны: NOT BETWEEN не должен дополнять выборку до таблицы';
    END IF;
    IF (5 BETWEEN 1 AND NULL) IS NOT NULL OR (0 BETWEEN 1 AND NULL) IS NOT FALSE
       OR (0 NOT BETWEEN 1 AND NULL) IS NOT TRUE OR (5 NOT BETWEEN 1 AND NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'predicates.md#диапазоны: неизвестная граница и FALSE AND UNKNOWN';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- predicates.md :: Текстовое сопоставление / Экранирование
-- ---------------------------------------------------------------------------
-- В PostgreSQL знак экранирования действует и без явной клаузы ESCAPE.
DO $$
BEGIN
    IF NOT ('скидка 50% на всё' LIKE '%50\%%') THEN
        RAISE EXCEPTION 'predicates.md#экранирование: обратный слэш обязан экранировать БЕЗ клаузы ESCAPE';
    END IF;
    IF ('скидка 5099 на всё' LIKE '%50\%%') THEN
        RAISE EXCEPTION 'predicates.md#экранирование: экранированный %% не должен вести себя как wildcard';
    END IF;
    IF NOT ('скидка 50% на всё' LIKE '%50!%%' ESCAPE '!') THEN
        RAISE EXCEPTION 'predicates.md#экранирование: ESCAPE обязан менять символ экранирования';
    END IF;
    IF ('скидка 50% на всё' LIKE '%50!%%') THEN
        RAISE EXCEPTION 'predicates.md#экранирование: без ESCAPE символ ! не должен экранировать';
    END IF;
    IF NOT ('a\b' LIKE 'a\b' ESCAPE '') THEN
        RAISE EXCEPTION 'predicates.md#экранирование: ESCAPE '''' обязан отключать экранирование';
    END IF;
    IF NOT ('a\b' LIKE 'a\\b') THEN
        RAISE EXCEPTION 'predicates.md#экранирование: сам символ экранирования записывается удвоением';
    END IF;
    IF NOT ('user_1' LIKE 'user\_1') OR ('userX1' LIKE 'user\_1') THEN
        RAISE EXCEPTION 'predicates.md#экранирование: подчеркивание обязано экранироваться так же, как процент';
    END IF;
    IF NOT current_setting('standard_conforming_strings')::boolean THEN
        RAISE EXCEPTION 'predicates.md#экранирование: примеры карточки рассчитаны на standard_conforming_strings = on';
    END IF;
    IF NOT ('ABC' ILIKE 'abc') OR ('ABC' LIKE 'abc') THEN
        RAISE EXCEPTION 'predicates.md#текстовое-сопоставление: ILIKE нечувствителен к регистру, LIKE чувствителен';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- ordering.md :: имя результата, границы и равенство ключей
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF ARRAY(SELECT -n AS n FROM (VALUES (2),(1)) AS t(n) ORDER BY n) <> ARRAY[-2,-1]
       OR ARRAY(SELECT -n AS n FROM (VALUES (2),(1)) AS t(n) ORDER BY n+0) <> ARRAY[-1,-2] THEN
        RAISE EXCEPTION 'ordering.md: разрешение отдельного имени и имени внутри выражения';
    END IF;
    IF ARRAY(SELECT points FROM (VALUES (1),(1),(2),(2),(3)) AS t(points)
             ORDER BY points OFFSET 1 FETCH FIRST 2 ROWS WITH TIES) <> ARRAY[1,2,2]
       OR ARRAY(SELECT points FROM (VALUES (1,1),(1,2),(2,3),(2,4)) AS t(points,id)
                ORDER BY points,id OFFSET 1 FETCH FIRST 2 ROWS WITH TIES) <> ARRAY[1,2] THEN
        RAISE EXCEPTION 'ordering.md: смещение слева и расширение по всему ключу справа';
    END IF;
    BEGIN
        PERFORM 1 LIMIT -1;
        RAISE EXCEPTION 'errors.md: отрицательный LIMIT принят';
    EXCEPTION WHEN SQLSTATE '2201W' THEN
        IF SQLERRM <> 'LIMIT must not be negative' THEN RAISE; END IF;
    END;
    BEGIN
        PERFORM 1 OFFSET -1;
        RAISE EXCEPTION 'errors.md: отрицательный OFFSET принят';
    EXCEPTION WHEN SQLSTATE '2201X' THEN
        IF SQLERRM <> 'OFFSET must not be negative' THEN RAISE; END IF;
    END;
END $$;

-- ---------------------------------------------------------------------------
-- deduplication.md :: механика DISTINCT и DISTINCT ON
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT (25.50::numeric = 25.5::numeric) THEN
        RAISE EXCEPTION 'deduplication.md#distinct-механика: numeric 25.50 и 25.5 обязаны быть одним значением';
    END IF;
    IF (SELECT count(*) FROM (SELECT DISTINCT city FROM addresses) t)
       >= (SELECT count(*) FROM (SELECT DISTINCT city, postal_code FROM addresses) t) THEN
        RAISE EXCEPTION 'deduplication.md#distinct-механика: лишняя колонка обязана расширять ключ дедупликации';
    END IF;
    -- DISTINCT ON без ORDER BY легален
    PERFORM (SELECT count(*) FROM (SELECT DISTINCT ON (product_id) product_id, variant_id FROM product_variants) t);
    IF ARRAY(SELECT DISTINCT ON (a,b) v FROM (VALUES (1,2,6),(1,2,7),(2,1,8)) AS t(a,b,v)
             ORDER BY b,a,v DESC) <> ARRAY[8,7]
       OR (SELECT count(*) FROM (SELECT DISTINCT ON (a,b) a,b
           FROM (VALUES (1,2),(1,2),(2,2)) AS t(a,b) ORDER BY b) d) <> 2 THEN
        RAISE EXCEPTION 'deduplication.md: начальный набор выражений DISTINCT ON';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- errors.md :: сигнатуры ошибок приведены дословно
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    got text;
    checks text[][] := ARRAY[
        ['SELECT DISTINCT product_name FROM academy.products ORDER BY price',
         'for SELECT DISTINCT, ORDER BY expressions must appear in select list'],
        ['SELECT DISTINCT ON (product_name) product_name FROM academy.products ORDER BY price',
         'SELECT DISTINCT ON expressions must match initial ORDER BY expressions'],
        ['SELECT product_name FROM academy.products FETCH FIRST 2 ROWS WITH TIES',
         'WITH TIES cannot be specified without ORDER BY clause'],
        ['SELECT DISTINCT ON (a,b) v FROM (VALUES (1,2,3)) AS t(a,b,v) ORDER BY b,v,a',
         'SELECT DISTINCT ON expressions must match initial ORDER BY expressions'],
        ['SELECT price * 1.1 AS pm FROM academy.products WHERE pm > 100',
         'column "pm" does not exist']
    ];
    i int;
BEGIN
    FOR i IN 1 .. array_length(checks, 1) LOOP
        got := NULL;
        BEGIN
            EXECUTE checks[i][1];
        EXCEPTION WHEN others THEN
            got := SQLERRM;
        END;
        IF got IS NULL THEN
            RAISE EXCEPTION 'errors.md: запрос перестал падать, ожидалась ошибка "%"', checks[i][2];
        END IF;
        IF got <> checks[i][2] THEN
            RAISE EXCEPTION 'errors.md: текст ошибки разошелся. Ожидалось "%", получено "%"', checks[i][2], got;
        END IF;
    END LOOP;
END $$;

\echo 'Справочные карточки: все проверяемые утверждения подтверждены на стенде.'
