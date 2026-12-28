# Дальнейшее чтение

## Long Read

В Using EXPLAIN сравни соединения до и после добавления ограничения на внешний вход. Сопоставь `Inner Unique`, `Join Filter` и эффект повторного чтения с правилами модуля 03.

## Sources

- [PostgreSQL 18 · `using-explain`](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · `planner-optimizer`](https://www.postgresql.org/docs/18/planner-optimizer.html)
- [PostgreSQL 18 · Combining Multiple Indexes](https://www.postgresql.org/docs/18/indexes-bitmap-scans.html)
- [PostgreSQL 18 · `indexes-index-only-scans`](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL 18 · `runtime-config-query`](https://www.postgresql.org/docs/18/runtime-config-query.html)

## Self-Study Prompts

Почему кэширование ключа с тысячами совпадений иногда менее полезно, чем ключа без совпадений? Как это проверить по счетчикам?

[К оглавлению](README.md)
