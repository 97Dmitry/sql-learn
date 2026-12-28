-- Срез видимой схемы для автономных подсказок и проверки Codex. Только чтение.
WITH columns AS (
    SELECT t.relname AS name, a.attnum,
           jsonb_strip_nulls(jsonb_build_object(
               'name', a.attname,
               'type', format_type(a.atttypid, a.atttypmod),
               'nullable', NOT a.attnotnull,
               'key', CASE WHEN EXISTS (
                   SELECT FROM pg_constraint c
                   WHERE c.conrelid = t.oid AND c.contype = 'p' AND a.attnum = ANY(c.conkey)
               ) THEN true END,
               'ref', (
                   SELECT p.relname || '.' || b.attname
                   FROM pg_constraint c
                   JOIN pg_class p ON p.oid = c.confrelid
                   JOIN pg_attribute b ON b.attrelid = p.oid
                     AND b.attnum = c.confkey[array_position(c.conkey, a.attnum)]
                   WHERE c.conrelid = t.oid AND c.contype = 'f' AND a.attnum = ANY(c.conkey)
               )
           )) AS col
    FROM pg_class t
    JOIN pg_attribute a ON a.attrelid = t.oid
    WHERE t.relnamespace = 'academy'::regnamespace AND t.relkind = 'r'
      AND a.attnum > 0 AND NOT a.attisdropped
)
SELECT jsonb_object_agg(name, description)
FROM (
    SELECT name, jsonb_agg(col ORDER BY attnum) AS description
    FROM columns GROUP BY name
) AS tables;
