# Границы чтения

## Definitions

Грязное чтение видит незавершенную чужую запись. Неповторяющееся чтение — новый результат по уже прочитанному ключу из-за чужой фиксации. Фантом — изменение набора, удовлетворяющего повторенному предикату. Аномалия сериализации означает, что вместе результаты успешно завершенных транзакций невозможно объяснить никаким их последовательным порядком.

## Syntax and Forms

`BEGIN ISOLATION LEVEL READ COMMITTED;` (RC), `… REPEATABLE READ;` (RR), `… SERIALIZABLE;`. Выбери уровень до первого запроса к данным. Значение по умолчанию на чистой установке — RC, но роль, БД и клиент могут его изменить.

Четвертое имя в стандарте — `READ UNCOMMITTED`. PostgreSQL принимает его, но использует правила RC: незавершенную запись другого клиента обычным `SELECT` увидеть нельзя. Отличай запрошенное название уровня от доступной аномалии. Для проверки нужен интервал между чужим изменением и его фиксацией, когда в другом окне читают ту же строку.

## Logical Model

В RC обычный `SELECT` получает снимок на команду, следующая команда может увидеть новые фиксации. В RR один снимок данных устанавливается при первом требующем его операторе. Сериализуемый режим добавляет проверку опасных зависимостей. На всех уровнях видны собственные предыдущие изменения. Гарантия касается данных и не стабилизирует, например, значение `clock_timestamp()`.

## Core Examples

<!-- check:read -->
```sql
SELECT current_setting('default_transaction_isolation') AS configured,
       current_setting('transaction_isolation') AS active_level;
```

```text
read committed │ read committed
```

В A зафиксируй начальные данные ниже. Для каждой пары клиентов используй новую группу: `1` для RC, `2` для RR, `3` и `4` понадобятся далее. В первой части A дважды читает `id,on_call` по своей группе с условием `on_call` и сортировкой по `id`. Между чтениями B выключает дежурство у 1, добавляет 3 с дежурством и фиксирует обе команды. Установи точный ключ группы в обоих окнах.

```sql
BEGIN;
CREATE TABLE sandbox.duty10(team int, id int, on_call boolean NOT NULL, PRIMARY KEY(team,id));
INSERT INTO sandbox.duty10 SELECT t,i,true FROM generate_series(1,4) t CROSS JOIN generate_series(1,2) i;
SELECT team,id,on_call FROM sandbox.duty10 ORDER BY team,id;
COMMIT;
```

```sql
-- Только B для первой группы, после первого чтения A
BEGIN;
SELECT id,on_call FROM sandbox.duty10 WHERE team=1 ORDER BY id;
UPDATE sandbox.duty10 SET on_call=false WHERE team=1 AND id=1;
INSERT INTO sandbox.duty10 VALUES (1,3,true);
COMMIT;
```

Прогноз для A: RC `{1,2} → {2,3}`, RR `{1,2} → {1,2}`. Осторожно: `count(*)` везде 2, такой тест не различает фантом. Заверши A. Сравни с отдельной выборкой после блока. В PostgreSQL RR сильнее минимальной гарантии стандарта в части фантомов.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-03) · [Документация](91-further-reading.md#sources)
