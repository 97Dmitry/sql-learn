# Дальнейшее чтение

## Какие соединения можно переставить

В примерах `EXPLAIN` сравни планы до и после ограничения внешней стороны соединения. Найди `Inner Unique` и `Join Filter`. Какое свойство данных нужно доказать для первого признака? Может ли условие второго исключить все пары и при этом сохранить левую строку?

В описании планировщика изучи ограничения перестановок внешних, полу- и антисоединений. В исходниках ветки PostgreSQL 18 сравни, как `nodeSetOp.c` считает повторения строки и как `nodeRecursiveunion.c` отбирает строки следующей итерации.

## Когда выгодно запомнить результат поиска

Сравни два часто повторяющихся ключа. Для одного нет совпадений, для другого их несколько тысяч. Почему кэширование пустого результата иногда выгоднее? Как различить по счётчикам вытеснение старой записи и невозможность сохранить результат целиком?

Перепиши скалярный счётчик заказов через предварительную группировку. Как оставить в результате пользователя без заказов с нулевым счётчиком? Сопоставь планы для одного пользователя и для всех. Когда сокращение числа поисков не окупит предварительную группировку?

## Источники

- [PostgreSQL 18 · Чтение планов `EXPLAIN`](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · Выбор плана запроса](https://www.postgresql.org/docs/18/planner-optimizer.html)
- [PostgreSQL 18 · Совместное использование нескольких индексов](https://www.postgresql.org/docs/18/indexes-bitmap-scans.html)
- [PostgreSQL 18 · Сканирование только по индексу](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL 18 · Параметры планировщика](https://www.postgresql.org/docs/18/runtime-config-query.html)
- [PostgreSQL 18 · явные соединения](https://www.postgresql.org/docs/18/explicit-joins.html) · [параметры EXPLAIN](https://www.postgresql.org/docs/18/sql-explain.html)
- [Планировщик PostgreSQL 18 · допустимые перестановки](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/optimizer/README)
- Исполнитель PostgreSQL 18: [агрегаты](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeAgg.c), [окна](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeWindowAgg.c), [операции над наборами](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeSetOp.c), [рекурсия](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/nodeRecursiveunion.c).

[К оглавлению](README.md)
