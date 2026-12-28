# Путь, уровень и ключ выдачи

## Definitions

Обход в глубину для выдачи помещает поддерево первого ребенка перед следующим ребенком. Обход в ширину ставит все вершины уровня перед более глубокими. Внутри уровня нужно еще определить приоритет, особенно при нескольких путях.

## Syntax and Forms

`SEARCH DEPTH FIRST BY id SET dfs` или `SEARCH BREADTH FIRST BY id SET bfs`; если одновременно задан `CYCLE`, `SEARCH` записывается раньше. Имена добавляемых столбцов должны быть свободны.

## Core Examples

<!-- check:read -->
```sql
WITH RECURSIVE edges(src,dst) AS (
  VALUES (1,2),(1,3),(1,4),(2,5),(3,6),(5,7),(6,8)
), walk(id) AS (
  VALUES (1) UNION ALL SELECT e.dst FROM walk w JOIN edges e ON w.id=e.src
) SEARCH BREADTH FIRST BY id SET bfs CYCLE id SET repeated USING path
SELECT array_agg(id ORDER BY bfs,path) AS breadth,
       array_agg(id ORDER BY path) AS depth FROM walk WHERE NOT repeated;
```

```text
{1,2,3,4,5,6,7,8} │ {1,2,5,7,3,6,8,4}
```

`path` — лексикографический ключ пути: префикс находится перед продолжением, сравнение расходящихся ветвей начинается с первого различия. Для требуемой сортировки в глубину по тем же полям `CYCLE` уже предоставил нужную величину. Отдельный `SEARCH DEPTH FIRST` для нее добавит сходную работу.

<!-- check:read -->
```sql
WITH RECURSIVE edges(src,dst) AS (VALUES (1,2),(1,3),(2,4)),
walk(id,lvl) AS (
  VALUES (1,0) UNION ALL
  SELECT e.dst,w.lvl+1 FROM walk w JOIN edges e ON e.src=w.id WHERE w.lvl<1
) SEARCH DEPTH FIRST BY id SET dfs
SELECT id,lvl,EXISTS(SELECT 1 FROM edges WHERE src=id) AND lvl=1 AS at_cut
FROM walk ORDER BY dfs;
```

```text
1 │ 0 │ f
2 │ 1 │ t
3 │ 1 │ f
```

## Advanced Notes

Предельная глубина — предохранитель. Отметка выше говорит, есть ли на границе исходящее ребро; в циклических данных надо уточнить, позволяет ли оно дойти до новой для пути вершины. Это отдельное свойство от полноты по всем достигнутым идентификаторам.

## Hidden Pitfalls

Число простых путей в ациклическом графе может быть экспоненциальным. Перенос пути делает каждую строку шире. Внешний `LIMIT` иногда прекращает чтение рано, но сортировка и другие потребители могут сначала запросить весь результат. Включай условие остановки в сам обход и проверяй границы на маленьком графе.

[Оглавление](README.md) · [Правила урока](../../../reference/module-06.md#урок-04) · [Документация](91-further-reading.md#sources)
