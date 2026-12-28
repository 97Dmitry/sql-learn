# Проверка старых данных по этапам

## Definitions

Установить ограничение для новых изменений можно раньше, чем проверять всю историю. Для `CHECK` и обычного FK это устоявшийся путь. В PostgreSQL 18 доступно и именованное ограничение `NOT NULL` с `NOT VALID`. На `UNIQUE` прием не распространяется. Не путай с отключенным принуждением (`NOT ENFORCED`).

`VALIDATE CONSTRAINT` берет на изменяемой таблице `SHARE UPDATE EXCLUSIVE`: обычные вставки и обновления совместимы с этим режимом, другие валидации той же таблицы и обычный `VACUUM` конкурируют с ним. Это режим отдельного этапа. Если объединить добавление и проверку под одной сильной блокировкой, выигрыш в доступности исчезнет.

## Core Examples

В учебном опыте повторяем последовательность внутри одного отката. В рабочем плане между этапами нужны отдельные короткие транзакции: ранее взятая сильная блокировка иначе удерживается до самого конца. Источник для исторического значения 7 известен из первичного документа, а не выбран для прохождения проверки.

```sql
BEGIN;
CREATE TABLE sandbox.bin (id int PRIMARY KEY, shelf int);
INSERT INTO sandbox.bin VALUES (1,NULL),(2,4);
ALTER TABLE sandbox.bin ADD CONSTRAINT has_shelf CHECK (shelf IS NOT NULL) NOT VALID;
SELECT convalidated FROM pg_constraint
WHERE conrelid='sandbox.bin'::regclass AND conname='has_shelf';
-- До исправления VALIDATE завершился бы ошибкой.
UPDATE sandbox.bin SET shelf=7 WHERE id=1 AND shelf IS NULL;
ALTER TABLE sandbox.bin VALIDATE CONSTRAINT has_shelf;
ALTER TABLE sandbox.bin ALTER COLUMN shelf SET NOT NULL;
ALTER TABLE sandbox.bin DROP CONSTRAINT has_shelf;
SELECT id,shelf FROM sandbox.bin ORDER BY id;
ROLLBACK;
```

## Logical Model

Сначала научи всех писателей заполнять `shelf`. После установки `CHECK` новая строка с `NULL` не пройдет. Старая с `NULL` может оставаться, но даже обновление другого ее поля вызывает проверку строки. Исправления должны быть повторяемыми, небольшими и защищенными от перезаписи уже заполненного значения. Для подтверждения проверь `convalidated` и число нарушителей. У FK учти также блокировку `ROW SHARE` на цели при валидации.

## Advanced Notes

Валидный `CHECK`, доказывающий отсутствие `NULL`, позволяет PostgreSQL пропустить повторное сканирование при `SET NOT NULL`, если не удалить доказательство в той же команде. Сильная блокировка на смену формы остается. При нехватке окна ожидай отказ по `lock_timeout` и переноси этап после анализа очереди.

## Hidden Pitfalls

`ADD FOREIGN KEY` запрашивает `SHARE ROW EXCLUSIVE` на обеих таблицах. `ADD CHECK NOT VALID` сокращает работу под блокировкой, но не отменяет ее. Проверяй совместимость фиксации каждого этапа с предыдущей и следующей версиями приложения.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-05) · [Документация](91-further-reading.md#sources)
