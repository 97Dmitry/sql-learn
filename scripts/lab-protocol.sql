-- Для psql в отдельных сеансах course-A, course-B и course-observer.
-- Скрипт только читает служебные сведения и выводит одну строку JSON.
-- Скопируй строки из терминалов в общий файл .jsonl в кодировке UTF-8.
-- Часы и PID берутся на сервере. События отмечай вручную.
--
-- Перед командой задай переменные psql и выполни этот файл через \i.
--   \set journal_event send
--   \set journal_tag SAVEPOINT
--   \set journal_tx T
-- После ответа сразу измени journal_event на finish, укажи новое состояние
-- и выполни файл ещё раз. I означает вне транзакции, T — в транзакции,
-- E — прерванную транзакцию. Для подключения используй connect, для выхода
-- close, для запроса отмены cancel. Время метки может отличаться от времени
-- самой команды. Следующий вызов заново запишет выбранный тип события.
--
-- Служебный SELECT тоже может зафиксировать снимок транзакции. Если
-- порядок получения снимка существенен, пропусти вызовы после BEGIN до
-- SET TRANSACTION SNAPSHOT или первой выборки, задающей снимок.
-- В прерванной транзакции SELECT не выполнится. Сохрани код в psql командой
--   \set journal_code :SQLSTATE
-- После отката отметь ошибку (finish, E) с этим кодом. В журнале останется
-- время регистрации после отката. Отдельно отметь откат и текущее состояние.
--
-- В наблюдателе задай journal_event snapshot и известные PID в journal_a,
-- journal_b. Если сеанс сменился, укажи новый PID. Значение 0 исключает сеанс.
-- SQL, пароли и параметры подключения в журнал не передаются.
\if :{?journal_event}
\else
  \set journal_event connect
\endif
\if :{?journal_tx}
\else
  \set journal_tx ?
\endif
\if :{?journal_tag}
\else
  \set journal_tag SQL
\endif
\if :{?journal_a}
\else
  \set journal_a 0
\endif
\if :{?journal_b}
\else
  \set journal_b 0
\endif
\if :{?journal_code}
\else
  \set journal_code :SQLSTATE
\endif
WITH current_session AS (
  SELECT a.pid, pg_catalog.substr(a.application_name,8) AS slot,
         (EXTRACT(EPOCH FROM a.backend_start)*1000)::bigint AS link
  FROM pg_catalog.pg_stat_activity a WHERE a.pid=pg_catalog.pg_backend_pid()
  AND a.application_name IN ('course-A','course-B','course-observer')
), chosen(slot,pid) AS (
  SELECT * FROM (VALUES ('A', :'journal_a'::integer), ('B', :'journal_b'::integer),
                        ('observer', pg_catalog.pg_backend_pid())) AS supplied(slot,pid)
  WHERE :'journal_event'='snapshot' AND EXISTS (SELECT 1 FROM current_session WHERE slot='observer')
),
clock AS MATERIALIZED (
  SELECT (EXTRACT(EPOCH FROM pg_catalog.clock_timestamp())*1000)::bigint AS at
), watched AS MATERIALIZED (
  SELECT a.pid, c.slot, a.state, a.wait_event_type, a.wait_event,
         (EXTRACT(EPOCH FROM a.backend_start)*1000)::bigint AS started,
         (EXTRACT(EPOCH FROM a.xact_start)*1000)::bigint AS transaction,
         (EXTRACT(EPOCH FROM a.query_start)*1000)::bigint AS command
  FROM chosen c JOIN pg_catalog.pg_stat_activity a ON a.pid=c.pid
  WHERE a.datname=pg_catalog.current_database() AND a.application_name='course-' || c.slot
    AND (a.pid=pg_catalog.pg_backend_pid() OR a.usename=current_user OR c.slot='admin')
), numbered AS (
  SELECT l.pid, l.locktype, l.mode, l.granted, l.relation, l.transactionid, l.waitstart,
    pg_catalog.row_number() OVER (PARTITION BY l.pid ORDER BY l.granted, l.waitstart, l.locktype, l.mode, l.relation) n
  FROM pg_catalog.pg_locks l JOIN watched w ON w.pid=l.pid
), processes AS (
  SELECT w.pid, w.slot, COALESCE(w.state,'other') AS state,
    w.wait_event_type AS wait, CASE WHEN w.wait_event_type='Lock' THEN w.wait_event END AS event,
    w.started, w.transaction, w.command,
    ARRAY(SELECT b.pid FROM watched b WHERE b.pid=ANY(pg_catalog.pg_blocking_pids(w.pid)) ORDER BY b.pid) AS blockers,
    COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'resource',l.locktype,'mode',l.mode,'granted',l.granted,'relation',l.relation::bigint,
      'xid',l.transactionid::text::bigint,'since',(EXTRACT(EPOCH FROM l.waitstart)*1000)::bigint) ORDER BY l.n)
      FROM numbered l WHERE l.pid=w.pid AND l.n<=60),'[]'::jsonb) AS locks,
    (SELECT pg_catalog.count(*) FROM numbered l WHERE l.pid=w.pid AND l.n>60) AS omitted
  FROM watched w
)
SELECT pg_catalog.jsonb_build_object('format','sql-learn.transactions/1','source','terminal','events',
  pg_catalog.jsonb_build_array(pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'id',1,'at',c.at,'slot',s.slot,'link',s.link,'pid',s.pid,'kind',:'journal_event',
    'tx',CASE WHEN :'journal_tx' IN ('I','T','E') THEN :'journal_tx' ELSE '?' END,
    'code',CASE WHEN :'journal_event'='finish' AND :'journal_code' ~ '^[A-Z0-9]{5}$'
      AND :'journal_code'<>'00000' THEN :'journal_code' END,
    'tags',CASE WHEN :'journal_event' IN ('send','finish') THEN pg_catalog.jsonb_build_array(
      CASE WHEN :'journal_tag' IN ('BEGIN','COMMIT','ROLLBACK','ROLLBACK TO','SAVEPOINT','RELEASE',
        'SELECT','INSERT','UPDATE','DELETE','TRUNCATE','MERGE','CREATE','DROP','ALTER','SET','RESET',
        'COPY','CALL','DO','LOCK','EXPLAIN','PREPARE','EXECUTE','LISTEN','NOTIFY','UNLISTEN','SHOW','VACUUM','ANALYZE')
      THEN :'journal_tag' ELSE 'SQL' END) END
  )) || CASE WHEN :'journal_event'='snapshot' THEN pg_catalog.jsonb_build_object('snapshot',
       (SELECT pg_catalog.jsonb_agg(p ORDER BY p.slot) FROM processes p)) ELSE '{}'::jsonb END))
FROM current_session s CROSS JOIN clock c
WHERE :'journal_event' IN ('connect','send','finish','cancel','close','lost')
   OR (:'journal_event'='snapshot' AND s.slot='observer')
\g (format=unaligned tuples_only=on)
\unset journal_code
