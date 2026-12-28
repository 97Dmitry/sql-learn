# Ресурс и покрытие во времени

## Definitions

Начиная с PostgreSQL 18 последним столбцом `PRIMARY KEY` или `UNIQUE` можно указать диапазон или мультидиапазон с `WITHOUT OVERLAPS`. Предыдущие компоненты сравниваются на равенство. Для типичного целого номера помещения требуется поддержка сравнения через GiST; ее предоставляет `btree_gist`. Наличие проверяют в целевой базе даже при наличии пакета на сервере.

## Core Examples

<!-- check:read -->
```sql
SELECT EXISTS(SELECT FROM pg_extension WHERE extname='btree_gist') AS installed;
```

```text
f
```

## Syntax and Forms

Следующая модель для чтения. Не устанавливай расширений и не выполняй этот DDL на базовом стенде. Оба варианта защиты показаны как альтернативы: при обычном `EXCLUDE` непустоту задают отдельно.

```sql
CREATE TABLE sandbox.license (
    shop int NOT NULL, active daterange NOT NULL,
    PRIMARY KEY (shop, active WITHOUT OVERLAPS)
);
CREATE TABLE sandbox.usage_log (
    shop int NOT NULL, used daterange NOT NULL CHECK (NOT isempty(used)),
    FOREIGN KEY (shop, PERIOD used) REFERENCES sandbox.license (shop, PERIOD active)
);
-- Для запрета пересечений без временного FK:
-- EXCLUDE USING gist (shop WITH =, active WITH &&)
```

## Advanced Notes

Для временной ссылки PostgreSQL сопоставляет не период с одним равным значением, а период с совокупным покрытием строк нужного владельца. Соседние разрешения могут вместе покрыть использование. Один день без права делает ссылку неверной, даже если начало и конец использования попадают в действительные разрешения. Для временных FK есть ограничения на действия при изменении цели; сверяй `CREATE TABLE`, не переноси механически каскады обычных ссылок.

Модель покрытия для заведомо непустого периода и двух существующих групп. На реальном внешнем соединении пустую группу без прав обработай отдельно: `range_agg` вернет `NULL`.

<!-- check:read -->
```sql
SELECT shop,range_agg(active) AS cover,
       range_agg(active) @> int4range(2,6) AS sufficient
FROM (VALUES (1,int4range(1,3)), (1,int4range(3,7)),
             (2,int4range(1,3)), (2,int4range(4,7))) t(shop,active)
GROUP BY shop ORDER BY shop;
```

```text
1 │ {[1,7)} │ t
2 │ {[1,3),[4,7)} │ f
```

## Hidden Pitfalls

Для времени суток вместо `daterange` выбирай `tstzrange`, если сравниваются физические моменты. В отличие от дискретных дат явные `[]` для непрерывных отметок времени не превращаются в `[)` с «плюс одной единицей». Условие с полуоткрытыми границами при необходимости проверь явно.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-04) · [Документация](91-further-reading.md#sources)
