# Дальнейшее чтение

## Выбор операции для двух аргументов

В главе о массивах найди пример с литералом без указанного типа справа от `||`. Сравни, как PostgreSQL трактует строку, содержащую число, и строку в формате массива. Почему в одном случае возникает ошибка ввода? Сопоставь результат с вызовами `array_cat` и `array_append`, где назначение аргументов задано именем функции.

## Источники

- [PostgreSQL 18: Создание массивов и обращение к элементам](https://www.postgresql.org/docs/18/arrays.html)
- [PostgreSQL 18: Функции и операторы для массивов](https://www.postgresql.org/docs/18/functions-array.html)
- [PostgreSQL 18: Сравнения с `ANY` и `ALL`](https://www.postgresql.org/docs/18/functions-comparisons.html)
- [PostgreSQL 18: Получение индексов с `generate_subscripts`](https://www.postgresql.org/docs/18/functions-srf.html)
- [PostgreSQL 18: Табличные функции и `WITH ORDINALITY`](https://www.postgresql.org/docs/18/queries-table-expressions.html)

## Когда отрицание сравнения даёт NULL

Возьми `x = 4` и по очереди подставь в `NOT (x = ANY(a))` массивы `{3,4}`, `{3,NULL}`, `{4,NULL}`. Затем замени `x` на `NULL` и добавь два случая: пустой массив и неизвестный массив. Какие ограничения на `x`, массив и его элементы гарантируют только `true` или `false`? В разделе о сравнениях найди, какая часть рассуждения зависит от строгости оператора.

[К оглавлению](README.md)
