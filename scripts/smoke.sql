\set ON_ERROR_STOP on

-- =====================================================================
-- Smoke-check учебного стенда.
--
-- Проверяет две разные вещи:
--   1. Стенд поднялся и схема на месте.
--   2. В данных сохранились свойства, на которых стоят лекции и практики.
--
-- Второе важнее первого. Датасет намеренно "грязный": ничьи, NULL,
-- дубликаты и множественные оплаты — это учебный материал, а не шум.
-- Если такое свойство исчезнет после правки сидов и `docker compose down -v`,
-- задание молча станет некорректным, и обнаружится это только на проверке
-- решения. Поэтому каждый инвариант ниже помечен тем, что от него зависит.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Схема и объем данных
-- ---------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.schemata WHERE schema_name = 'academy'
    ) THEN
        RAISE EXCEPTION 'Schema academy does not exist';
    END IF;
END
$$;

DO $$
BEGIN
    IF (SELECT count(*) FROM academy.users) < 10 THEN
        RAISE EXCEPTION 'users dataset is unexpectedly small';
    END IF;

    IF (SELECT count(*) FROM academy.products) < 10 THEN
        RAISE EXCEPTION 'products dataset is unexpectedly small';
    END IF;

    IF (SELECT count(*) FROM academy.product_reviews) < 5 THEN
        RAISE EXCEPTION 'product_reviews dataset is unexpectedly small';
    END IF;
END
$$;

-- ---------------------------------------------------------------------
-- 2. Инварианты учебного материала
--    Каждая проверка названа тем, что сломается при ее нарушении.
-- ---------------------------------------------------------------------
DO $$
DECLARE
    with_ties_rows INTEGER;
BEGIN
    -- lesson-01, раздел Deterministic Top-N.
    -- Лекция утверждает, что top-5 по цене возвращает 6 строк из-за ничьей.
    -- Это единственная проверка, которая воспроизводит пример лекции дословно.
    SELECT count(*) INTO with_ties_rows
    FROM (
        SELECT product_id
        FROM academy.products
        WHERE is_archived = FALSE
        ORDER BY price DESC
        FETCH FIRST 5 ROWS WITH TIES
    ) t;

    IF with_ties_rows <= 5 THEN
        RAISE EXCEPTION
            'lesson-01: пример WITH TIES в лекции сломан — ожидалось больше 5 строк, получено %',
            with_ties_rows;
    END IF;

    -- lesson-01, детерминированный top-N: без ничьей задача теряет смысл.
    IF NOT EXISTS (
        SELECT 1 FROM academy.products
        WHERE is_archived = FALSE
        GROUP BY price HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'lesson-01: нет ни одной ничьей по price среди неархивных товаров';
    END IF;

    -- lesson-01: задачи на IS NULL требуют реальных NULL в этих полях.
    IF NOT EXISTS (SELECT 1 FROM academy.users WHERE birth_date IS NULL) THEN
        RAISE EXCEPTION 'lesson-01: нет строк с users.birth_date IS NULL';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM academy.products WHERE rating IS NULL) THEN
        RAISE EXCEPTION 'lesson-01/02: нет строк с products.rating IS NULL';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM academy.payments WHERE paid_at IS NULL) THEN
        RAISE EXCEPTION 'lesson-02: нет платежей с paid_at IS NULL';
    END IF;
END
$$;

DO $$
BEGIN
    -- lesson-02, DISTINCT ON: без ничьей по ключу сортировки задача
    -- на детерминированный выбор строки становится тривиальной.
    IF NOT EXISTS (
        SELECT 1 FROM academy.price_history
        GROUP BY product_id, valid_from HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'lesson-02 task 15/23: нет tie-case в price_history (product_id, valid_from)';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM academy.product_reviews
        GROUP BY product_id, created_at HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'lesson-02 task 17: нет tie-case в product_reviews (product_id, created_at)';
    END IF;

    -- lesson-02 task 18: нужен пользователь с несколькими адресами.
    IF NOT EXISTS (
        SELECT 1 FROM academy.addresses GROUP BY user_id HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'lesson-02 task 18: нет пользователя с несколькими адресами';
    END IF;

    -- lesson-02 task 19: нужен повторяющийся product_name.
    IF NOT EXISTS (
        SELECT 1 FROM academy.products GROUP BY product_name HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'lesson-02 task 19: нет дубликата product_name';
    END IF;

    -- lesson-02 task 12: все три ветки CASE должны быть непустыми,
    -- иначе задача не проверяет построение price_bucket.
    IF NOT EXISTS (SELECT 1 FROM academy.products WHERE price >= 300)
       OR NOT EXISTS (SELECT 1 FROM academy.products WHERE price >= 80 AND price < 300)
       OR NOT EXISTS (SELECT 1 FROM academy.products WHERE price < 80) THEN
        RAISE EXCEPTION 'lesson-02 task 12: одна из веток price_bucket пуста';
    END IF;
END
$$;

DO $$
BEGIN
    -- lesson-02 task 22 ссылается на конкретные заказы 11 и 15.
    -- Если у них перестанет быть несколько оплат, задание потеряет смысл.
    IF (SELECT count(*) FROM academy.payments WHERE order_id = 11) < 2 THEN
        RAISE EXCEPTION 'lesson-02 task 22: у заказа 11 меньше двух оплат';
    END IF;

    IF (SELECT count(*) FROM academy.payments WHERE order_id = 15) < 2 THEN
        RAISE EXCEPTION 'lesson-02 task 22: у заказа 15 меньше двух оплат';
    END IF;

    -- lesson-02 task 06: выборка по марту 2024 должна быть непустой.
    IF NOT EXISTS (
        SELECT 1 FROM academy.orders
        WHERE created_at >= DATE '2024-03-01' AND created_at < DATE '2024-04-01'
    ) THEN
        RAISE EXCEPTION 'lesson-02 task 06: нет заказов за март 2024';
    END IF;
END
$$;

-- ---------------------------------------------------------------------
-- 3. Сводка
-- ---------------------------------------------------------------------
SELECT version();

SELECT
    (SELECT count(*) FROM academy.users)           AS users,
    (SELECT count(*) FROM academy.products)        AS products,
    (SELECT count(*) FROM academy.orders)          AS orders,
    (SELECT count(*) FROM academy.product_reviews) AS reviews,
    (SELECT count(*) FROM academy.payments)        AS payments;

SELECT count(*) AS multi_payment_orders
FROM (
    SELECT order_id
    FROM academy.payments
    GROUP BY order_id
    HAVING count(*) > 1
) AS s;
