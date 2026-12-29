# Дополнительное чтение

## Как сервер выбирает перегрузку

Сравни поиск оператора для `5 + '7'` и `'5' + '7'`. В какой момент становится существенным тип хотя бы одного аргумента? Затем прочитай про выбор функции: как `search_path` влияет на список кандидатов с одинаковым именем? В разделе о присваивании найди шаг, на котором сервер проверяет длину значения.

## Сравнение параметров разных типов

Возьми две пары строк с цифрами: одну с начальными нулями, другую с разным числом разрядов. Для каждой предскажи результаты `=` и `<` при сравнении как `integer` и как `text` в порядке `C`. Проверь прогноз. Какой тип параметра нужно передавать приложению для каждого варианта сравнения?

## Источники

- [PostgreSQL 18 · Числовые константы](https://www.postgresql.org/docs/18/sql-syntax-lexical.html)
- [PostgreSQL 18 · Правила преобразования типов](https://www.postgresql.org/docs/18/typeconv-overview.html)
- [PostgreSQL 18 · Выбор оператора](https://www.postgresql.org/docs/18/typeconv-oper.html)
- [PostgreSQL 18 · Выбор функции](https://www.postgresql.org/docs/18/typeconv-func.html)
- [PostgreSQL 18 · Общий тип в UNION, CASE и VALUES](https://www.postgresql.org/docs/18/typeconv-union-case.html)
- [PostgreSQL 18 · Приведение к типу столбца](https://www.postgresql.org/docs/18/typeconv-query.html)
- [PostgreSQL 18 · Выражения и порядок вычислений](https://www.postgresql.org/docs/18/sql-expressions.html)
- [PostgreSQL 18 · Типы выражений и проверка ввода](https://www.postgresql.org/docs/18/functions-info.html)
- [PostgreSQL 18 · Таблица значений VALUES](https://www.postgresql.org/docs/18/sql-values.html)
- [PostgreSQL 18 · Каталог преобразований pg_cast](https://www.postgresql.org/docs/18/catalog-pg-cast.html)

[К оглавлению](README.md)
