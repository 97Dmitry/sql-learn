# Три разных цены изменения

## Definitions

Миграция — согласованное изменение схемы, данных и контрактов читателей и писателей. Время ожидания доступа, сканирование для доказательства инварианта и перезапись физической таблицы — три разные статьи затрат. Большинство форм `ALTER TABLE` требуют `ACCESS EXCLUSIVE`, если документация не оговаривает слабее. Даже быстрая правка метаданных может ждать читающую транзакцию и создать очередь.

## Syntax and Forms

`ADD COLUMN c тип [DEFAULT выражение]`, `ALTER COLUMN c SET DEFAULT выражение`, `ALTER COLUMN c DROP DEFAULT`, `RENAME COLUMN c TO d`, `DROP COLUMN c`. Объединение подкоманд запрашивает сильнейшую необходимую блокировку. Переименование ломает клиентов со старым именем. Удаление с `RESTRICT` откажет при внешних зависимостях; `CASCADE` может снести представление и цепочку зависимостей.

```sql
BEGIN;
CREATE TABLE sandbox.pack (id int PRIMARY KEY);
INSERT INTO sandbox.pack VALUES (1);
ALTER TABLE sandbox.pack ADD COLUMN channel text DEFAULT 'old';
ALTER TABLE sandbox.pack ALTER COLUMN channel SET DEFAULT 'new';
INSERT INTO sandbox.pack(id) VALUES (2);
SELECT id,channel FROM sandbox.pack ORDER BY id;
ROLLBACK;
```

## Logical Model

Ожидаются `1,old` и `2,new`. Если бы первая команда добавила столбец без умолчания, у первой строки сохранился бы `NULL`. Для обычного столбца с non-volatile выражением PostgreSQL может вычислить значение один раз при добавлении и выдавать его из метаданных старым строкам. `clock_timestamp()` изменчив, его нужно оценивать для строк при переписи. `now()` стабилен внутри транзакции: это одна отметка для истории, а не восстановление реального времени создания.

## Core Examples

Полезно различать форму добавления по каталогу, пока таблица не переписана. У `pg_attribute.atthasmissing` смысл физический: значение присоединяется при чтении отсутствующего атрибута. Этот флаг сам по себе не характеризует допустимость пропусков.

<!-- check:read -->
```sql
SELECT attname, attnotnull, atthasdef, attgenerated<>'' AS computed
FROM pg_attribute WHERE attrelid='academy.products'::regclass
  AND attname IN ('price','rating','status') AND NOT attisdropped
ORDER BY attnum;
```

```text
price │ t │ f │ f
rating │ f │ f │ f
status │ t │ t │ f
```

## Counterexamples and Anti-Patterns

`DROP COLUMN` обычно не уплотняет все старые страницы сразу. Расчет «удалили половину столбцов — освободили половину диска» неверен. Перед переписью учитывай старую и новую копии, индексы, журнал и нагрузку на реплики.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-05) · [Документация](91-further-reading.md#sources)
