# Дальнейшее чтение

## Проверка адресов и битов при преобразовании типов

В документации о сетевых адресах сравни прямой ввод `cidr` и явное приведение из `inet`. Проверь, что произойдёт с адресом `198.51.100.35/27` в каждом случае. Какие из пяти битов узла изменятся при вычислении адреса сети, а какие уже равны нулю?

В описаниях `get_bit` для `bytea` и битовой строки найди правило нумерации. Нарисуй два байта подряд и укажи, где окажутся номера 0, 7, 8 и 15 для каждого типа.

Сопоставь перечни функций UUID в PostgreSQL 18 и 17. Какие функции понадобятся для создания идентификатора версии 7 и извлечения времени? Проверь, доступны ли они в обеих версиях без расширений.

## Источники

- [PostgreSQL 18: Ввод и вывод логических значений](https://www.postgresql.org/docs/18/datatype-boolean.html)
- [PostgreSQL 18: Перечисления и порядок меток](https://www.postgresql.org/docs/18/datatype-enum.html)
- [PostgreSQL 18: Формат UUID](https://www.postgresql.org/docs/18/datatype-uuid.html)
- [PostgreSQL 18: Создание UUID и извлечение версии и времени](https://www.postgresql.org/docs/18/functions-uuid.html)
- [PostgreSQL 17: Функции UUID для сравнения версий](https://www.postgresql.org/docs/17/functions-uuid.html)
- [PostgreSQL 18: Типы сетевых адресов](https://www.postgresql.org/docs/18/datatype-net-types.html)
- [PostgreSQL 18: Операторы и функции для адресов и сетей](https://www.postgresql.org/docs/18/functions-net.html)
- [PostgreSQL 18: Тип `bytea`](https://www.postgresql.org/docs/18/datatype-binary.html)
- [PostgreSQL 18: Кодирование и обработка байтов](https://www.postgresql.org/docs/18/functions-binarystring.html)
- [PostgreSQL 18: Битовые строки фиксированной и переменной длины](https://www.postgresql.org/docs/18/datatype-bit.html)
- [PostgreSQL 18: Побитовые операции](https://www.postgresql.org/docs/18/functions-bitstring.html)

## Как сохранить историю этапов

Этап `review` больше нельзя выбирать для новых заявок, но он должен остаться в старых. Сравни переименование метки перечисления с хранением отдельной даты окончания действия этапа в справочнике. Что увидит читатель старой заявки в каждом случае? Как отличить переименование этапа от его отмены?

[К оглавлению](README.md)
