# Счетчики, размер и смысл

## Definitions

Индекс требует места, работы при вставке и части обновлений, журналирования изменений для обычных журналируемых таблиц и последующей очистки. При удалении под MVCC старый адрес не обязан немедленно исчезнуть. Раздувание — избыточно занятое место относительно полезного содержимого и требуемого запаса. Один размер или наличие свободного места не доказывает проблему.

## Syntax and Forms

`pg_stat_user_indexes` содержит накопительные показатели. `pg_index` описывает свойства каждого индекса. `pg_constraint.conindid` ссылается на обеспечивающий индекс для части ограничений; у внешнего ключа это индекс на стороне **ссылки на целевой ключ**, а не автоматически созданный индекс дочерних колонок.

```sql
SELECT s.schemaname,s.relname,s.indexrelname,pg_relation_size(s.indexrelid) AS bytes,
       i.indisunique,i.indisprimary,i.indisvalid,i.indisready,
       s.idx_scan,s.last_idx_scan,s.idx_tup_read,s.idx_tup_fetch
FROM pg_stat_user_indexes s JOIN pg_index i ON i.indexrelid=s.indexrelid
WHERE s.schemaname='academy' ORDER BY bytes DESC,s.indexrelname;
SELECT stats_reset FROM pg_stat_database WHERE datname=current_database();
```

`stats_reset` базы — лишь ориентир: счетчики отдельных объектов могли сбрасываться независимо. Снимай разности на одной базе и узле до и после представительного периода, проверяй сбросы и замену объекта. Статистика может публиковаться с задержкой и кэшироваться внутри транзакции. Данные запросов с читающей реплики не учитываются в счетчиках самого первичного узла.

## Core Examples

<!-- check:read -->
```sql
SELECT ic.relname AS idx, i.indisunique, i.indisprimary,
       EXISTS (SELECT FROM pg_constraint c WHERE c.conindid=ic.oid) AS constraint_ref
FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid
WHERE indrelid='academy.addresses'::regclass ORDER BY ic.relname;
```

```text
addresses_pkey │ t │ t │ t
idx_addresses_one_primary_per_user │ t │ f │ f
```

## Logical Model

Уникальный частичный индекс обеспечивает правило даже без `pg_constraint`. Проверь внешние ключи, исключающие ограничения, идентификатор репликации `indisreplident`, планы периодических работ и график запуска. При bitmap-доступе полученные записи относятся к индексу, а извлечение строк учитывается на уровне таблицы. `Index Only Scan` может вообще не ходить в heap. Один узел может сделать несколько поисков. Из разности счетчиков нельзя получить точное число «бесполезных» запросов.

## Counterexamples and Anti-Patterns

Редкий отчет на закрытии года за последние две недели не запускался. Ноль не отличает такой индекс от случайного дубля. Даже полное совпадение первого столбца двух индексов ничего не доказывает без сравнения порядка, оператора, коллации, предиката, уникальности, выражений, нагрузки и ширины.

## Почему размеры «таблицы» расходятся

Для обычной таблицы `pg_relation_size` без второго параметра показывает основную часть файла отношения. `pg_table_size` учитывает также служебные части и связанное хранение TOAST. `pg_indexes_size` суммирует индексы самой таблицы. `pg_total_relation_size` объединяет две последние величины. Вычитая из общего размера только основную часть, легко ошибочно отнести служебное пространство к индексам.

<!-- check:read -->
```sql
SELECT pg_total_relation_size(t) = pg_table_size(t) + pg_indexes_size(t) AS accounted,
       pg_table_size(t) >= pg_relation_size(t) AS includes_main, pg_size_pretty(1048576::bigint)
FROM (VALUES ('academy.orders'::regclass)) AS r(t);
```

```text
t │ t │ 1024 kB
```

`regclass` разрешает имя в идентификатор отношения. У `pg_size_pretty` результат текстовый, используются степени 1024 и пороги переключения единиц. Разность, сумму и сортировку считай в байтах до форматирования. Проверка равенства выше рассчитана на неизменный стенд: параллельный рост файлов между вызовами не замораживается снимком MVCC. У секционированной таблицы измеряй и суммируй физические секции отдельно.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-06) · [Документация](91-further-reading.md#sources)
