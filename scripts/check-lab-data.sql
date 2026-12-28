-- Контракт 08.07. Только чтение. Выполняется учеником на его sandbox.events.
-- Полная проверка готовности также требует сверить DDL и два независимых прогона.
-- Сечения для 11.02, 11.03, 11.06 и 15.08 обязательны только на полном объёме.
WITH overall AS (
    SELECT count(*) AS n, count(DISTINCT event_id) AS keys,
           min(event_id) AS first_id, max(event_id) AS last_id,
           count(*) FILTER (WHERE occurred_at IS DISTINCT FROM
               timestamptz '2024-01-01 00:00+00' + (event_id - 1) * interval '1 minute') AS wrong_time,
           count(*) FILTER (WHERE channel IS DISTINCT FROM
               CASE WHEN state = 'ok' THEN 'web' ELSE 'app' END) AS wrong_channel,
           count(*) FILTER (WHERE amount IS NULL OR amount NOT BETWEEN 0.01 AND 10000) AS bad_amount,
           count(DISTINCT amount) AS amounts,
           count(*) - count(note) AS missing_notes,
           count(*) FILTER (WHERE note IS NOT NULL AND note <> 'заказ ' || event_id) AS wrong_notes,
           count(*) FILTER (WHERE account_id = 9 AND occurred_at >= '2024-02-01 00:00+00'
                            AND occurred_at < '2024-03-01 00:00+00') AS feb_account_9,
           count(*) FILTER (WHERE account_id = 4 AND occurred_at >= '2024-03-01 00:00+00'
                            AND occurred_at < '2024-04-01 00:00+00') AS mar_account_4,
           count(*) FILTER (WHERE account_id = 4 AND state = 'failed') AS failed_account_4,
           count(*) FILTER (WHERE account_id = 17) AS account_17,
           count(*) FILTER (WHERE account_id = 5 AND state = 'failed') AS failed_account_5,
           count(*) FILTER (WHERE state = 'failed' AND occurred_at >= '2024-02-01 00:00+00'
                            AND occurred_at < '2024-03-01 00:00+00') AS feb_failed
    FROM sandbox.events
), accounts AS (
    SELECT count(*) AS groups, count(id) = count(*) AS ids_present,
           min(id) AS lo, max(id) AS hi, min(n) AS least_rows
    FROM (SELECT account_id AS id, count(*) AS n FROM sandbox.events GROUP BY account_id) a
), halves AS (
    SELECT (event_id > o.n / 2) AS second_half,
           count(*) AS size, count(*) FILTER (WHERE state = 'ok') AS good,
           count(*) FILTER (WHERE state = 'pending') AS pending,
           count(*) FILTER (WHERE state = 'failed') AS failed
    FROM sandbox.events CROSS JOIN overall o GROUP BY 1
), checks AS (
    SELECT n,
           n IN (2000,200000) AND keys = n AND first_id = 1 AND last_id = n AS keys_ok,
           wrong_time = 0 AS time_ok,
           ids_present AND groups = 1000 AND lo = 1 AND hi = 1000 AND least_rows >= 2 AS accounts_ok,
           (SELECT count(*) = 2 AND bool_and(
               size = o.n / 2 AND good * 100 = size * 80
               AND pending * 100 = size * 19 AND failed * 100 = size
           ) FROM halves) AS distribution_ok,
           wrong_channel = 0 AS channel_ok,
           bad_amount = 0 AND amounts >= 100 AS amounts_ok,
           wrong_notes = 0 AND missing_notes * 10 = n AS notes_ok,
           feb_account_9, mar_account_4, failed_account_4, account_17, failed_account_5, feb_failed,
           CASE WHEN n = 200000 THEN
               feb_account_9 > 20 AND mar_account_4 >= 2 AND failed_account_4 >= 2
               AND account_17 > 15 AND failed_account_5 > 5 AND feb_failed > 50
           END AS workloads_ok
    FROM overall o CROSS JOIN accounts
)
SELECT n, keys_ok, time_ok, accounts_ok, distribution_ok, channel_ok, amounts_ok, notes_ok,
       feb_account_9, mar_account_4, failed_account_4, account_17, failed_account_5, feb_failed, workloads_ok,
       (n = 200000 AND keys_ok AND time_ok AND accounts_ok AND distribution_ok
        AND channel_ok AND amounts_ok AND notes_ok AND workloads_ok) IS TRUE AS full_sample_ok
FROM checks;
