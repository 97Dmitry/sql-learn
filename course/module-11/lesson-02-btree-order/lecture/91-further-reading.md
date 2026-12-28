# Дальнейшее чтение

## Long Read

Сравни упорядоченный доступ B-tree с `top-N` после последовательного чтения. Подумай, чем отличаются память и количество просмотренных кандидатов, если условие редко выполняется в начале индекса.

## Sources

- [PostgreSQL 18 · `indexes-types`](https://www.postgresql.org/docs/18/indexes-types.html)
- [PostgreSQL 18 · `indexes-ordering`](https://www.postgresql.org/docs/18/indexes-ordering.html)
- [PostgreSQL 18 · `indexes-index-only-scans`](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL 18 · `sql-createindex`](https://www.postgresql.org/docs/18/sql-createindex.html)
- [PostgreSQL 18 · `using-explain`](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · `sql-explain`](https://www.postgresql.org/docs/18/sql-explain.html)

## Self-Study Prompts

Найди в плане ситуацию, когда дополнительное поле совпало с требованием выдачи, но мешает другой фильтр. Измени только проекцию и запиши проверяемый прогноз.

[К оглавлению](README.md)
