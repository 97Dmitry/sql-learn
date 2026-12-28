# Роли категории, родителя и предка

## Definitions

Self join — соединение источника с другим вхождением того же источника. Нового ключевого слова в SQL для него нет. В модели списка смежности строка узла содержит идентификатор непосредственного родителя. У корня ссылка отсутствует. Корень может одновременно быть листом.

## Syntax and Forms

`categories AS child LEFT JOIN categories AS parent ON parent.category_id = child.parent_category_id`. Обозначения обязательны для однозначной ссылки на обе роли. Обрати внимание, с какой стороны стоит внешний ключ: он принадлежит ребенку.

## Core Examples

<!-- check:read -->
```sql
SELECT c.category_id, c.category_name, c.parent_category_id, p.category_name AS parent_name
FROM categories AS c
LEFT JOIN categories AS p ON p.category_id = c.parent_category_id
ORDER BY c.category_id;
```

```text
1 │ Electronics │ ∅ │ ∅
2 │ Laptops │ 1 │ Electronics
3 │ Accessories │ 1 │ Electronics
4 │ Home │ ∅ │ ∅
5 │ Office │ ∅ │ ∅
6 │ Clearance │ ∅ │ ∅
7 │ Monitors │ 1 │ Electronics
8 │ Desks │ 4 │ Home
9 │ Stationery │ 5 │ Office
10 │ Seasonal │ ∅ │ ∅
11 │ Bundles │ 1 │ Electronics
```

## Logical Model

При уникальном `parent.category_id` у каждого узла не больше одного родителя, поэтому количество строк слева сохраняется. В обратную сторону ребенок не уникален по `parent_category_id`. Каждый родитель даст столько пар, сколько у него детей, либо одно дополнение. Для поиска листьев проверь, нашелся ли хоть один ребенок.

<!-- check:read -->
```sql
SELECT p.category_id AS leaf_id, p.parent_category_id IS NULL AS is_root
FROM categories AS p
LEFT JOIN categories AS c ON c.parent_category_id = p.category_id
WHERE c.category_id IS NULL
ORDER BY p.category_id;
```

```text
2 │ f
3 │ f
6 │ t
7 │ f
8 │ f
9 │ f
10 │ t
11 │ f
```

## Counterexamples and Anti-Patterns

Еще одно соединение `LEFT JOIN categories AS g ON g.category_id = p.parent_category_id` поднимется на шаг выше. Если вместо `p` подставить исходное `c`, второй раз будет найден тот же родитель. Если написать `INNER JOIN`, пропадут все узлы, для которых не хватило глубины.

## Advanced Notes

Внешний ключ гарантирует существование известного родителя, но сам по себе допускает `A → A` и `A → B → A`. Конечная цепочка соединений всегда остановится после заданного числа шагов. Это еще не доказательство отсутствия цикла.

[Оглавление](README.md) · [Правила урока](../../../reference/module-03.md#урок-05) · [Документация](91-further-reading.md#sources)
