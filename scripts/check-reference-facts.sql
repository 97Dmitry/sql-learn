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
-- Заведено после того, как лекция 05-text-matching.md больше года утверждала
-- обратное: что без клаузы ESCAPE процент всегда остается wildcard. Утверждение
-- было ложным, а поймать его было нечем — LIKE не проверялся здесь вообще.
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
