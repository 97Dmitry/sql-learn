# Что с чем несовместимо

## Definitions

Блокировка связывает ресурс, режим и владельца. Два клиента могут одновременно держать совместимые режимы. При конфликте запрос по умолчанию ждет. Блокировки транзакции живут до ее завершения; откат к точке освобождает приобретенные после нее.

## Syntax and Forms

`SELECT … FROM … FOR { UPDATE | NO KEY UPDATE | SHARE | KEY SHARE } [OF alias, …] [NOWAIT | SKIP LOCKED]`. `OF` ограничивает набор отношений в соединении. Не пытайся блокировать итог `GROUP BY`, `DISTINCT`, оконной функции или операций над множествами на том же уровне. Нужна идентифицируемая строка.

Для одной строки разных транзакций в таблице перечислены **конфликты**. Сокращения здесь: K — KEY SHARE, S — SHARE, N — NO KEY UPDATE, U — UPDATE.

```text
Запрос  Конфликтующие режимы
K       U
S       N U
N       S N U
U       K S N U
```

## Logical Model

`DELETE` требует U, некоторая правка ключа также U, обычное изменение прочих столбцов — N. `SELECT` без требования строковой блокировки читает снимок. Отдельно берется режим таблицы: `ACCESS SHARE` для чтения, `ROW SHARE` для блокирующего чтения, `ROW EXCLUSIVE` для обычной записи. Слово ROW в этих названиях историческое.

Табличные режимы по порядку: 1 `ACCESS SHARE`, 2 `ROW SHARE`, 3 `ROW EXCLUSIVE`, 4 `SHARE UPDATE EXCLUSIVE`, 5 `SHARE`, 6 `SHARE ROW EXCLUSIVE`, 7 `EXCLUSIVE`, 8 `ACCESS EXCLUSIVE`. Матрица симметрична. Проверяй запрошенный и уже выданный режимы, а при очереди учитывай также ожидающих впереди.

```text
Запрос    Конфликты на том же отношении
1         8
2         7 8
3         5 6 7 8
4         4 5 6 7 8
5         3 4 6 7 8
6         3 4 5 6 7 8
7         2 3 4 5 6 7 8
8         1 2 3 4 5 6 7 8
```

## Core Examples

Для обычного чтения на `academy` можно подтвердить табличный режим, не удерживая строк. Внутреннее чтение содержит реальное обращение к таблице.

<!-- check:read -->
```sql
SELECT p.product_id,l.mode,l.granted FROM products p CROSS JOIN pg_locks l
WHERE p.product_id=1 AND l.pid=pg_backend_pid() AND l.locktype='relation'
  AND l.relation='academy.products'::regclass AND l.mode='AccessShareLock';
```

```text
1 │ AccessShareLock │ t
```

## Counterexamples and Anti-Patterns

`LOCK TABLE sandbox.jobs10 IN SHARE MODE NOWAIT` в блоке препятствует обычной записи другими клиентами, но не чтению. Пропущенный `IN … MODE` у `LOCK TABLE` запрашивает `ACCESS EXCLUSIVE`. Не экспериментируй с ним на общих таблицах. Даже строковая блокировка способна потребовать записи на диск.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-04) · [Документация](91-further-reading.md#sources)
