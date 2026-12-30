# Дальнейшее чтение

## Обмен двух уникальных значений

В описании `CREATE TABLE` сравни `NOT DEFERRABLE` и `DEFERRABLE INITIALLY IMMEDIATE`. Проследи, в какой момент проверят уникальность, если одна команда меняет местами коды двух строк. Почему одинаковый конечный набор кодов ещё не гарантирует успеха команды?

Уточни, какие ограничения могут служить арбитрами `ON CONFLICT`, то есть определять, какой конфликт обработает вставка.

## Уникальность после изменения регистра

Возьми коды `Ab` и `ab`. Выбери локаль и правило нормализации. Сначала сравни исходные строки, затем их варианты в одном регистре. Какое из этих сравнений должно определять, можно ли зарегистрировать второй код?

## Источники

- [PostgreSQL 18 · Проверки, ключи и ссылочная целостность](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18 · CREATE TABLE: столбцы и ограничения](https://www.postgresql.org/docs/18/sql-createtable.html)
- [PostgreSQL 18 · Каталог ограничений pg_constraint](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)
- [PostgreSQL 18 · Коды ошибок SQLSTATE](https://www.postgresql.org/docs/18/errcodes-appendix.html)
- [PostgreSQL 18 · Сравнения с NULL](https://www.postgresql.org/docs/18/functions-comparison.html)

[К оглавлению](README.md)
