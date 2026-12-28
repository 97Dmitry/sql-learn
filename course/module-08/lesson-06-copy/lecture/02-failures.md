# Ошибка строки и судьба партии

## Logical Model

По умолчанию `ON_ERROR stop`: первая ошибка прерывает всю команду. При `ignore` строка с плохим преобразованием отбрасывается. `REJECT_LIMIT 1` допускает ровно одну такую ошибку, вторая прерывает команду. Без предела пропуск не ограничен. `LOG_VERBOSITY verbose` дает детали; контролируй сообщения и не отправляй реальные значения в журнал разбора.

```text
\copy sandbox.intake(code,qty,note) FROM stdin WITH (FORMAT csv, ON_ERROR ignore, REJECT_LIMIT 1, LOG_VERBOSITY verbose)
a,10,ok
b,no,broken
c,0,ok
\.
```

В свежем блоке ожидай принятые `a,c`, отвергнутый `b` и сообщение об ошибке преобразования. Сверь `SELECT code,qty FROM sandbox.intake ORDER BY code;` и откати блок. Подстановка `-1` вместо `no` нарушит `CHECK`: команда завершится ошибкой. Ошибка структуры CSV или повтор ключа также не покрыты этой опцией.

## Advanced Notes

Для воспроизводимого карантина загрузи поля как текст вместе с устойчивым ключом записи, затем классифицируй и раздели хорошие и плохие. У `integer` доступна мягкая проверка ввода. Отсутствие количества разрешено текущей схемой. Знаменатель отчета — число исходных логических записей.

## Core Examples

<!-- check:read -->
```sql
WITH stage(code,raw_qty) AS (VALUES ('a','02'),('b','-1'),('c','no'),('d',NULL))
SELECT code,CASE WHEN raw_qty IS NULL THEN 'missing'
       WHEN NOT pg_input_is_valid(raw_qty,'integer') THEN 'bad_type'
       WHEN raw_qty::integer<0 THEN 'negative' ELSE 'ok' END AS reason
FROM stage ORDER BY code;
```

```text
a │ ok
b │ negative
c │ bad_type
d │ missing
```

## Hidden Pitfalls

`COPY FROM` проверяет ограничения и вызывает триггеры, записывает переданные значения identity даже в режиме `ALWAYS`. При отказе уже подготовленные физические версии могут занять место, хотя не видны читателям. `COPY` обычно экономит разбор и сетевые обмены относительно множества одиночных `INSERT`, но не дает встроенного `ON CONFLICT`. Измеряй время вместе с проверками и отдельно от них. Для учета прогресса существует `pg_stat_progress_copy`; у короткой операции можно не успеть увидеть строку.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-06) · [Документация](91-further-reading.md#sources)
