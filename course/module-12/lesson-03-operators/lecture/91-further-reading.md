# Дальнейшее чтение

## Long Read

В Using EXPLAIN сравни соединения до и после добавления ограничения на внешний вход. Сопоставь `Inner Unique`, `Join Filter` и эффект повторного чтения с правилами модуля 03.

В описании планировщика найди, как он исключает недопустимые перестановки внешних, полу- и антисоединений. Затем сравни алгоритмы выдачи повторов в `nodeSetOp.c` и хранения очередной порции в `nodeRecursiveunion.c`. Детали реализации относятся к ветке PostgreSQL 18.

## Sources

- [PostgreSQL 18 · `using-explain`](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · `planner-optimizer`](https://www.postgresql.org/docs/18/planner-optimizer.html)
- [PostgreSQL 18 · Combining Multiple Indexes](https://www.postgresql.org/docs/18/indexes-bitmap-scans.html)
- [PostgreSQL 18 · `indexes-index-only-scans`](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL 18 · `runtime-config-query`](https://www.postgresql.org/docs/18/runtime-config-query.html)
- [PostgreSQL 18 · явные соединения](https://www.postgresql.org/docs/18/explicit-joins.html) · [параметры EXPLAIN](https://www.postgresql.org/docs/18/sql-explain.html)
- [Планировщик PostgreSQL 18 · допустимые перестановки](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/optimizer/README)
- Исполнитель PostgreSQL 18: [агрегаты](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeAgg.c), [окна](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeWindowAgg.c), [операции над наборами](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeSetOp.c), [рекурсия](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeRecursiveunion.c).

## Self-Study Prompts

Почему кэширование ключа с тысячами совпадений иногда менее полезно, чем ключа без совпадений? Как это проверить по счетчикам?

Замени скалярный счётчик заказов на заранее собранные группы. Как сохранить пользователя без заказов и значение его счётчика? В каком месте нового плана исчезает повторная работа и при каком размере внешнего входа это может быть невыгодно?

[К оглавлению](README.md)
