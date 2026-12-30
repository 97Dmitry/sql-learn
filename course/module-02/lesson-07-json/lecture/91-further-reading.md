# Дальнейшее чтение

## Повторные совпадения при обходе вложенных объектов

Начни с примеров включения объектов и массивов `jsonb`. Затем в разделе о путях SQL/JSON найди пример с `.**`: этот шаг позволяет искать на разных уровнях вложенности. Проследи, как в режиме `lax` к одному полю можно прийти через массив и через его элемент. Сравни с `strict` и выясни, какой шаг пути даёт повтор.

## Источники

- [PostgreSQL 18: Типы JSON и правила включения](https://www.postgresql.org/docs/18/datatype-json.html)
- [PostgreSQL 18: Операторы и функции для JSON](https://www.postgresql.org/docs/18/functions-json.html)
- [PostgreSQL 18: Синтаксис путей SQL/JSON](https://www.postgresql.org/docs/18/functions-json.html#FUNCTIONS-SQLJSON-PATH)
- [PostgreSQL 18: Извлечение значений средствами SQL/JSON](https://www.postgresql.org/docs/18/functions-json.html#FUNCTIONS-SQLJSON-QUERYING)

## Проверка уникальности ключей при загрузке

Проверь текст `{"code":1,"code":2}` с помощью `IS JSON WITH UNIQUE KEYS`. Повтори проверку после преобразования в `jsonb` и обратно в текст. Сравни с преобразованием через `json`. На каком этапе ещё можно обнаружить повтор? Что следует проверять до сохранения документа?

[К оглавлению](README.md)
