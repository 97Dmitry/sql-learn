# По какому значению сравнивать

## Core Examples

У адреса электронной почты правило приложения — равенство после `lower` в выбранной локали. Это конкретная договоренность, она не описывает все системы почты и не выполняет нормализацию Unicode.

<!-- check:read -->
```sql
SELECT user_id,email FROM academy.users
WHERE lower(email)=lower('ANNA.IVANOVA@example.com');
```

```text
1 │ anna.ivanova@example.com
```

<!-- check:read -->
```sql
SELECT pg_get_indexdef(indexrelid,1,true) AS first_key,indisunique
FROM pg_index WHERE indexrelid='academy.idx_users_email_lower_unique'::regclass;
```

```text
lower(email) │ t
```

`CREATE INDEX events_note_fold ON sandbox.events (lower(note));` — форма для функции. Для общего выражения нужны дополнительные скобки: `CREATE INDEX events_plus ON sandbox.events ((amount + 1));`. Определение `WHERE occurred_at > now() - interval '7 days'` недопустимо для частичного индекса: сегодняшнее время движется без обновления строки.

## Hidden Pitfalls

Если вычислять день выражением `occurred_at::date` для `timestamptz`, результат зависит от `TimeZone`. Для дня UTC можно сравнить сам столбец с парой абсолютных границ или построить индекс на `((occurred_at AT TIME ZONE 'UTC')::date)` с правильными скобками. Для местного дня сначала проверь обе местные полуночи. Приведение подходящего типа у константы и функция над каждой строкой — разные ситуации; некоторые приведения и межтиповые сравнения уже поддержаны операторным семейством.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-03) · [Документация](91-further-reading.md#sources)
