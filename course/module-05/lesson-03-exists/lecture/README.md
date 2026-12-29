# 05.03. Проверка наличия и отсутствия строк с EXISTS и NOT EXISTS

[К модулю](../../README.md) · [Выжимка](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-05.md#урок-03)

1. [Заказы без неудачных попыток оплаты](00-orientation.md)
2. [Полусоединение и антисоединение](01-witnesses.md)
3. [Условие «для всех» и пустые группы](02-universality.md)
   - [Реляционное деление](02-universality.md#реляционное-деление)
   - [Когда EXISTS перестаёт находить строки](02-universality.md#когда-exists-перестаёт-находить-строки)
4. [Самопроверка](90-self-check.md)
5. [Дополнительное чтение и источники](91-further-reading.md)

Условия выполнения примеров: PostgreSQL 18, роль `sql_student`, `search_path = pg_catalog, academy`, `TimeZone = UTC`. В результатах `│` разделяет поля, `∅` означает SQL-`NULL`, `t` / `f` — логические значения.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
