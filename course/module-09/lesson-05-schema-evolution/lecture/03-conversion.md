# Изменение смысла и типа

## Syntax and Forms

Если присваивающего приведения нет или оно меняет смысл, задавай преобразование явно. Сначала проверь все исходные классы: неверный синтаксис, переполнение, округление, схлопывание разных ключей. Старое умолчание часто приходится снять и после преобразования определить заново. Зависимые индексы и проверки требуют повторного разбора; некоторые зависимости блокируют изменение типа.

## Core Examples

<!-- check:read -->
```sql
SELECT raw, pg_input_is_valid(raw,'integer') AS fits,
       CASE WHEN pg_input_is_valid(raw,'integer') THEN raw::int END AS parsed
FROM (VALUES ('1'),('01'),('н/д'),('2147483648')) v(raw) ORDER BY raw COLLATE "C";
```

```text
01 │ t │ 1
1 │ t │ 1
2147483648 │ f │ ∅
н/д │ f │ ∅
```

```sql
BEGIN;
CREATE TABLE sandbox.duration (id int PRIMARY KEY, seconds int DEFAULT 60);
INSERT INTO sandbox.duration VALUES (1,90);
ALTER TABLE sandbox.duration ALTER COLUMN seconds DROP DEFAULT;
ALTER TABLE sandbox.duration ALTER COLUMN seconds TYPE interval
  USING seconds * interval '1 second';
ALTER TABLE sandbox.duration RENAME COLUMN seconds TO elapsed;
ALTER TABLE sandbox.duration ALTER COLUMN elapsed SET DEFAULT interval '1 minute';
SELECT id,elapsed FROM sandbox.duration;
ROLLBACK;
```

## Counterexamples and Anti-Patterns

В рабочей системе преобразование «на месте» может исключить откат клиента. Более безопасная траектория: добавить новый столбец, согласовать одновременную запись обоих форматов, догрузить историю порциями, сравнить оба направления и только затем переключить чтение. Сохраняй старый формат до окончания окна возврата. Необратимое изменение требует исходника или проверенной резервной копии.

## Advanced Notes

Изменение типа может переписать таблицу и удаляет статистику столбца; запланируй `ANALYZE`. Для старого снимка полная перезапись имеет особую видимость: если транзакция еще не обращалась к таблице с момента получения снимка, после переписи та может показаться пустой. См. также [оговорки MVCC](https://www.postgresql.org/docs/18/mvcc-caveats.html).

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-05) · [Документация](91-further-reading.md#sources)
