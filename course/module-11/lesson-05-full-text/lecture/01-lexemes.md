# От текста к поисковому условию

## Definitions

Парсер выделяет токены и их классы. Конфигурация сопоставляет классу список словарей. Словарь может нормализовать токен до одной или нескольких лексем, признать стоп-словом или передать дальше. Нормализация до основы (стемминг) может и объединить различные по смыслу слова, и пропустить синонимы. `simple` и `english` решают разные задачи.

## Core Examples

<!-- check:read -->
```sql
SELECT to_tsvector('simple','The lights are shining') AS literal,
       to_tsvector('english','The lights are shining') AS normalized;
```

```text
'are':3 'lights':2 'shining':4 'the':1 │ 'light':2 'shine':4
```

<!-- check:read -->
```sql
SELECT alias,token,dictionary,lexemes FROM ts_debug('english','The lamps') WITH ORDINALITY
WHERE alias='asciiword' ORDER BY ordinality;
```

```text
asciiword │ The │ english_stem │ {}
asciiword │ lamps │ english_stem │ {lamp}
```

## Syntax and Forms

`plainto_tsquery` соединяет значимые слова через И. `phraseto_tsquery` сохраняет требование порядка и расстояния. `to_tsquery` принимает специальный язык: `&`, `|`, `!`, `<->` (следующая позиция), `<N>` (расстояние N), префикс `:*` и метки весов. Строка из двух слов без соединителя здесь может дать синтаксическую ошибку. `websearch_to_tsquery` подходит для свободного ввода: распознает кавычки, `OR`, минус, терпимо разбирает пунктуацию. Параметры передаются отдельно от SQL.

<!-- check:read -->
```sql
SELECT plainto_tsquery('english','light and sound'),
       phraseto_tsquery('english','light and sound'),
       websearch_to_tsquery('english','"desk lamp" OR light -broken');
```

```text
'light' & 'sound' │ 'light' <2> 'sound' │ 'desk' <-> 'lamp' | 'light' & !'broken'
```

## Logical Model

Позиции в векторе отсчитываются с учетом отфильтрованных слов. Фраза с промежуточным стоп-словом может совпасть с другим словом на той же позиции: это проверка расстояния между сохранившимися лексемами. `::tsvector` разбирает готовое представление; он не запускает словари за тебя.

<!-- check:read -->
```sql
SELECT to_tsvector('english','light bright sound') @@
       phraseto_tsquery('english','light and sound') AS positional,
       numnode(plainto_tsquery('english','the and')) AS nodes,
       querytree(to_tsquery('english','!broken')) AS index_part;
```

```text
t │ 0 │ T
```

## Counterexamples and Anti-Patterns

Ноль узлов после удаления стоп-слов — пустой запрос. Не превращай его автоматически в выдачу всех документов. У запроса только с отрицанием могут быть узлы, но не быть положительной опоры для быстрого поиска: `querytree` может показать `T`. Зафиксируй политику приложения для обоих случаев.

## Чем измеряется расстояние

`tsquery` — тип поискового условия над лексемами. Оператор `@@` проверяет соответствие `tsvector` такому условию. В записи `a <N> b` требуется точная разница позиций `N`; `<->` означает `<1>`. Префикс `:*` относится к началу лексемы после обработки словарями. Результат зависит от конфигурации, которую лучше указывать явно на обеих сторонах сравнения.

<!-- check:read -->
```sql
SELECT q, v @@ q AS hit, v @@ to_tsquery('simple', 'red <2> fox') AS across_gap,
       v @@ to_tsquery('simple', 'fo:*') AS prefix
FROM (SELECT to_tsvector('simple', 'Red swift fox') AS v,
             to_tsquery('simple', 'red <-> fox') AS q) AS s;
```

```text
'red' <-> 'fox' │ f │ t │ t
```

`red` на первой позиции, `fox` — на третьей. Можно поменять `swift` на другое одно слово, не меняя расстояние. Нельзя заключить, что поиск по `<2>` проверил само среднее слово. Прямое приведение строки к `tsquery` предполагает уже подготовленные лексемы и не заменяет нормализацию через `to_tsquery`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-05) · [Документация](91-further-reading.md#sources)
