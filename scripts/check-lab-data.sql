-- Контракт 08.07. Только чтение. Выполняется учеником на его sandbox.events.
-- Полная проверка готовности также требует сверить DDL и два независимых прогона.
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
           count(*) FILTER (WHERE note IS NOT NULL AND note <> 'заказ ' || event_id) AS wrong_notes
    FROM sandbox.events
), accounts AS (
    SELECT count(*) AS groups, min(id) AS lo, max(id) AS hi, min(n) AS least_rows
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
           groups = 1000 AND lo = 1 AND hi = 1000 AND least_rows >= 2 AS accounts_ok,
           (SELECT count(*) = 2 AND bool_and(
               size = o.n / 2 AND good * 100 = size * 80
               AND pending * 100 = size * 19 AND failed * 100 = size
           ) FROM halves) AS distribution_ok,
           wrong_channel = 0 AS channel_ok,
           bad_amount = 0 AND amounts >= 100 AS amounts_ok,
           wrong_notes = 0 AND missing_notes * 10 = n AS notes_ok
    FROM overall o CROSS JOIN accounts
)
SELECT n, keys_ok, time_ok, accounts_ok, distribution_ok, channel_ok, amounts_ok, notes_ok,
       (n = 200000 AND keys_ok AND time_ok AND accounts_ok AND distribution_ok
        AND channel_ok AND amounts_ok AND notes_ok) IS TRUE AS full_sample_ok
FROM checks;
