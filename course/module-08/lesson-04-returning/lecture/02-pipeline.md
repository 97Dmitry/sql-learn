# Обмен через результат и общий снимок

## Logical Model

Рассмотри три набора: исходная `jobs`, выход удаляющего шага, фактически принятые строки `history`. Все части используют один снимок. Нельзя считать, что следующая по тексту часть видит уже исправленную базовую таблицу. Зависимость по возвращаемым данным описана явно; физический порядок независимых действий не определен.

## Core Examples

После подготовки производим перенос завершенных работ. Два первичных ключа в разных таблицах с одним номером здесь относятся к разным строкам. Предварительно исключи конфликт в приемнике.

```sql
SELECT j.id, h.id AS collision FROM sandbox.jobs j
LEFT JOIN sandbox.history h ON h.id=j.id WHERE j.state='done';
WITH moved AS (
    DELETE FROM sandbox.jobs WHERE state='done' RETURNING id,state,cost
), stored AS (
    INSERT INTO sandbox.history(id,state,cost) SELECT id,state,cost FROM moved
    RETURNING id
)
SELECT (SELECT count(*) FROM sandbox.jobs) AS before_count,
       (SELECT count(*) FROM moved) AS sent,
       (SELECT count(*) FROM stored) AS received,
       (SELECT count(*) FROM sandbox.history) AS old_history;
SELECT id,state FROM sandbox.jobs ORDER BY id;
SELECT id,state FROM sandbox.history ORDER BY id;
ROLLBACK;
```

Прогноз первой выдачи после изменения: `(3,2,2,0)`. Следующие команды уже видят свои изменения: в очереди 2, в истории 1 и 3. Если приемник нарушит уникальность, весь оператор завершится ошибкой. Подавлять ее через `DO NOTHING` без отдельного договора о сверке опасно: исчезновение у источника уже произошло.

## Counterexamples and Anti-Patterns

`WITH z AS (DELETE … RETURNING id) SELECT id FROM z LIMIT 1` удалит весь выбранный набор и покажет не более одного ключа. Чтобы ограничить действие, определи ровно нужные уникальные цели **до** DML. Даже невостребованный изменяющий CTE без `RETURNING` сработает, но использовать его как источник строк нельзя.

## Advanced Notes

Две модификации одной физической строки в одной команде не задают последовательность «сначала увеличить, потом удалить». PostgreSQL не поддерживает надежный выбор результата такого перекрытия. Либо разделяй цели, либо сделай несколько команд с проверками в одном блоке. Рекурсивная выборка может построить список ключей, но рекурсивная ссылка модифицирующей команды на себя запрещена.

## Hidden Pitfalls

Число строк основного оператора не включает счетчики всех побочных CTE. Проверяй их отдельными агрегатами и двусторонней сверкой ключей. Два одинаковых числа не доказывают равенство множеств.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-04) · [Документация](91-further-reading.md#sources)
