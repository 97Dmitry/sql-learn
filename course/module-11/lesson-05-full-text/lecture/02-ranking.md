# Веса, фразы между полями и ранжирование

## Core Examples

Меткам соответствуют стандартные веса D=0.1, C=0.2, B=0.4, A=1.0. Заголовку дадим A, телу D. `coalesce` нужен на каждом поле до построения вектора. Фильтр определяет множество совпадений; ранжирование располагает их внутри этого множества.

<!-- check:read -->
```sql
WITH docs AS (
  SELECT review_id,
    setweight(to_tsvector('english',coalesce(review_title,'')),'A') ||
    setweight(to_tsvector('english',coalesce(review_body,'')),'D') AS doc
  FROM academy.product_reviews
), q AS (SELECT websearch_to_tsquery('english','great OR good') AS term)
SELECT review_id,round(ts_rank_cd(doc,term)::numeric,3) AS score
FROM docs CROSS JOIN q WHERE doc @@ term
ORDER BY ts_rank_cd(doc,term) DESC, review_id LIMIT 4;
```

```text
7 │ 1.000
8 │ 1.000
10 │ 1.000
19 │ 1.000
```

Используй исходную оценку в порядке, округленную — для показа. `ts_rank` учитывает частоты, `ts_rank_cd` учитывает плотность совпадений. Параметры нормирования меняют оценку; встроенное ранжирование не использует статистику распространенности слова по всей коллекции. `strip` удаляет позиции и связанные веса, так что `ts_rank_cd` для полностью очищенного вектора даст ноль.

<!-- check:read -->
```sql
SELECT (to_tsvector('simple','desk') || to_tsvector('simple','lamp'))
         @@ phraseto_tsquery('simple','desk lamp') AS joined_phrase,
       ts_rank_cd(strip(to_tsvector('simple','lamp')),plainto_tsquery('simple','lamp')) AS no_positions;
```

```text
t │ 0
```

## Hidden Pitfalls

При склейке векторов позиции второй части сдвигаются. Последнее слово заголовка и первое слово тела могут образовать фразу. Если контракт запрещает это, проверяй фразу независимо внутри каждого поля. Если разрешено несколько слов в разных полях, отдельно уточни правило для фразы и для обычного И. `ts_headline` формирует фрагменты, вывод нельзя считать безопасной HTML-разметкой без обработки для места вставки.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-05) · [Документация](91-further-reading.md#sources)
