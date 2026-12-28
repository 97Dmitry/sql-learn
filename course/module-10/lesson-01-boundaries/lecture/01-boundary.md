# Что именно фиксируется

## Definitions

Транзакция задает общую судьбу изменений. В явном блоке результат `UPDATE 1` означает одну затронутую строку; до успешного `COMMIT` сохранение еще можно отменить. `UPDATE 0` — успешная команда, даже если бизнес-операция провалилась.

## Syntax and Forms

`BEGIN [ISOLATION LEVEL …] [READ ONLY | READ WRITE]` или `START TRANSACTION`; закончить — `COMMIT` либо `ROLLBACK`. В `psql` проверь `\echo :AUTOCOMMIT` и `\echo :ON_ERROR_ROLLBACK`. Для опытов нужны `on` и `off` соответственно. `ON_ERROR_STOP` влияет на обработку ошибок клиентом, транзакцию он не создает.

## Logical Model

Состояния: вне блока → в блоке → успешная фиксация или откат. Ошибка SQL внутри блока обычно переводит его в состояние отказа: следующая обычная команда дает `25P02`, первопричину ищи раньше. В `psql` стандартное приглашение меняется с `=>` на `=*>`, при ошибке — на `=!>`. Сразу выполни `\errverbose`. Вводить команды нужно по одной вручную, чтобы успеть записать ошибки.

## Core Examples

Подготовка на отдельном учебном экземпляре в A, имя свободно. Этот блок фиксируется специально, чтобы и B видел начальные значения. В остальных опытах используй новые имена или новые ключи.

```sql
BEGIN;
CREATE TABLE sandbox.bins10(
  bin integer PRIMARY KEY, qty integer NOT NULL CHECK(qty >= 0)
);
INSERT INTO sandbox.bins10(bin,qty) VALUES (1,5),(2,0);
SELECT bin,qty FROM sandbox.bins10 ORDER BY bin;
COMMIT;
```

Теперь A проверяет перенос двух единиц. Исключи конкурентное изменение данных в этом опыте. Сначала сравни факты по ключам и сумму, проверяй оба счетчика команд. При отклонении остановись и откати блок.

```sql
BEGIN;
SELECT bin,qty FROM sandbox.bins10 ORDER BY bin;
UPDATE sandbox.bins10 SET qty=qty-2 WHERE bin=1 AND qty>=2 RETURNING bin,qty;
UPDATE sandbox.bins10 SET qty=qty+2 WHERE bin=2 RETURNING bin,qty;
SELECT bin,qty FROM sandbox.bins10 ORDER BY bin;
-- Пауза для чтения в B, затем:
ROLLBACK;
```

В паузе B выполняет такую же обычную выборку в автокоммите. Ожидаются `5,0`, у A перед откатом `3,2`. После отката оба должны увидеть `5,0`. Проверка арифметического контракта отдельно от опыта:

<!-- check:read -->
```sql
WITH states(stage,a,b) AS (VALUES ('before',5,0),('partial',3,0),('after',3,2))
SELECT stage,a+b AS total,a>=0 AND b>=0 AND a+b=5 AS valid
FROM states ORDER BY stage COLLATE "C";
```

```text
after │ 5 │ t
before │ 5 │ t
partial │ 3 │ f
```

## Counterexamples and Anti-Patterns

Два отдельных вызова `psql -c` — разные соединения. `BEGIN` в первом не объединяет их. Обратный сюрприз: несколько команд в одной строке одного `-c` отправляются как один запрос и обычно выполняются в одной неявной транзакции. Не переноси поведение клиента на все драйверы.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-01) · [Документация](91-further-reading.md#sources)
