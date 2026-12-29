# Дальнейшее чтение

## Число групп при параллельном подсчёте

Сопоставь пример `ndistinct` с планом частичной агрегации. Пусть каждый из четырёх участников видит одни и те же три группы. Сколько промежуточных состояний придётся объединить? Повтори расчёт для ста тысяч групп, если каждая группа встречается только у одного участника. Почему для прогноза нагрузки недостаточно общего числа групп?

## Допустимость и стоимость параллельного плана

Сравни причины отсутствия параллельной части: слишком дорогой запуск процессов и вызов функции, запрещающей параллельное выполнение. Какие сведения можно получить из самого плана? Как проверить свойства функции без изменения её определения? Отдельно выясни, какие пороги регулируют компиляцию и оптимизацию машинного кода.

## Источники

- [PostgreSQL 18 · Статистика планировщика](https://www.postgresql.org/docs/18/planner-stats.html)
- [PostgreSQL 18 · Примеры многомерной статистики](https://www.postgresql.org/docs/18/multivariate-statistics-examples.html)
- [PostgreSQL 18 · Создание объектов статистики](https://www.postgresql.org/docs/18/sql-createstatistics.html)
- [PostgreSQL 18 · Поля представления `pg_stats_ext`](https://www.postgresql.org/docs/18/view-pg-stats-ext.html)
- [PostgreSQL 18 · Память и другие ресурсы сервера](https://www.postgresql.org/docs/18/runtime-config-resource.html)
- [PostgreSQL 18 · Параметры планировщика](https://www.postgresql.org/docs/18/runtime-config-query.html)
- [PostgreSQL 18 · Как выполняется параллельный запрос](https://www.postgresql.org/docs/18/how-parallel-query-works.html)
- [PostgreSQL 18 · Узлы параллельного плана](https://www.postgresql.org/docs/18/parallel-plans.html)
- [PostgreSQL 18 · Критерии выбора JIT](https://www.postgresql.org/docs/18/jit-decision.html)
- [PostgreSQL 18 · Область действия `SET` и `SET LOCAL`](https://www.postgresql.org/docs/18/sql-set.html)

[К оглавлению](README.md)
