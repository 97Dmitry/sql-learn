# LIMIT, FETCH и OFFSET

[Справка: сортировка и граница выборки](../../../reference/ordering.md)

[← Оглавление лекции](README.md) · [← ORDER BY, детерминизм и top-N](07-order-by-and-determinism.md) · [Дисциплина SQL-файла →](09-sql-file-discipline.md)

---

## LIMIT, FETCH, OFFSET
`LIMIT` ограничивает число строк только после того, как выборка уже сформирована и отсортирована.

```sql
SELECT product_name, rating
FROM academy.products
WHERE rating IS NOT NULL
ORDER BY rating DESC, product_name ASC
LIMIT 5;
```

### Что важно понимать
- `LIMIT` без `ORDER BY` почти всегда означает случайный фрагмент результата;
- разные `LIMIT/OFFSET` могут порождать разные execution plans;
- стандартный SQL-путь для ограничения строк — `FETCH FIRST ... ROWS ONLY`, и в PostgreSQL он тоже поддерживается.

### Advanced Notes
Если ты меняешь `LIMIT` и внезапно получаешь другой порядок строк без `ORDER BY`, это не "глюк PostgreSQL", а следствие того, что порядок без сортировки вообще не гарантируется.

---

[← Оглавление лекции](README.md) · [← ORDER BY, детерминизм и top-N](07-order-by-and-determinism.md) · [Дисциплина SQL-файла →](09-sql-file-discipline.md)
