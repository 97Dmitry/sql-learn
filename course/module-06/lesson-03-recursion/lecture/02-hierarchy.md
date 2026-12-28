# Глубина, направление и кратность пути

## Definitions

Корень не имеет родителя. За нулевую глубину примем корень, за глубину потомка — количество пройденных ребер. Лист не имеет исходящих ребер. Среди корней может оказаться и лист.

## Core Examples

<!-- check:read -->
```sql
WITH RECURSIVE tree(root,id,depth) AS (
  SELECT category_id,category_id,0 FROM categories WHERE parent_category_id IS NULL
  UNION ALL
  SELECT t.root,c.category_id,t.depth+1 FROM tree t
  JOIN categories c ON c.parent_category_id=t.id WHERE t.depth<10
)
SELECT root,count(*) AS nodes,max(depth) AS max_depth FROM tree GROUP BY root ORDER BY root;
```

```text
1 │ 5 │ 1
4 │ 2 │ 1
5 │ 2 │ 1
6 │ 1 │ 0
10 │ 1 │ 0
```

Текущий справочник неглубокий. Ограничитель в этом примере отражает бюджет разбора, он не является доказательством полноты дерева. Для проверки шага возьмем дерево с тремя ребрами до самых дальних листьев.

<!-- check:read -->
```sql
WITH RECURSIVE edges(src,dst) AS (
  VALUES (1,2),(1,3),(1,4),(2,5),(3,6),(5,7),(6,8)
), tree(id,depth) AS (
  VALUES (1,0) UNION ALL
  SELECT e.dst,t.depth+1 FROM tree t JOIN edges e ON e.src=t.id
)
SELECT depth,array_agg(id ORDER BY id) AS front FROM tree GROUP BY depth ORDER BY depth;
```

```text
0 │ {1}
1 │ {2,3,4}
2 │ {5,6}
3 │ {7,8}
```

Направление определено условием сопоставления. Для движения к родителям требуется найти ребра, у которых текущая вершина стоит на выходе, и передать на следующий шаг начало ребра. Не меняй направление, механически переименовывая поля.

<!-- check:read -->
```sql
WITH RECURSIVE edges(src,dst) AS (
  VALUES (1,2),(1,3),(2,4),(3,4),(4,1)
), reachable(id) AS (
  VALUES (1) UNION SELECT dst FROM reachable r JOIN edges e ON r.id=e.src
)
SELECT id FROM reachable ORDER BY id;
```

```text
1
2
3
4
```

## Advanced Notes

Фронты последнего примера: `{1}`, `{2,3}`, `{4}`, `{}`. Два маршрута к 4 выглядят одинаково в проекции `id`, возврат к 1 уже известен. На конечном графе с единственным полем вершины и `UNION` новых значений рано или поздно не останется. Если нужно получить достижимость из каждого источника, ключом может быть пара `(origin,id)`.

## Counterexamples and Anti-Patterns

Для того же графа проекция `(id,depth)` возвращает `(1,0)`, затем `(1,3)`, затем `(1,6)` и так далее. Здесь `UNION` не обеспечивает остановку до исчерпания ресурсов или диапазона типа. Не запускай такой пример. Для счета различных маршрутов без циклов важно сохранить оба пути в 4 и остановить именно повтор вершины **в том же пути**.

## Hidden Pitfalls

Обход от корней вообще не заходит в изолированный цикл. Сравнение достигнутых идентификаторов со всеми вершинами позволяет найти недостижимые компоненты, но еще не объясняет их причину. Внешний ключ сам на себя допускает цикл.

[Оглавление](README.md) · [Правила урока](../../../reference/module-06.md#урок-03) · [Документация](91-further-reading.md#sources)
