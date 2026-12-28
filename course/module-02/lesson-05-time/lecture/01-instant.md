# Шкала времени и AT TIME ZONE

## Definitions

`date` — календарная дата, `time` — время суток. `timestamp without time zone` хранит поля календаря и часов, без привязки к месту. `timestamp with time zone` (`timestamptz`) представляет момент, который PostgreSQL хранит в UTC и выводит в `TimeZone` сессии; исходный регион и смещение не сохраняются. Для будущего повторяющегося расписания часто нужны и местное время, и имя зоны.

## Syntax and Forms

Ввод без явной зоны в `timestamptz` интерпретируется в зоне сеанса. В уже объявленном литерале `TIMESTAMP '…+06'` смещение игнорируется. Надежнее явно задать тип и полное имя региона IANA: короткие обозначения могут быть неоднозначны. `current_setting('TimeZone')` показывает настройку. Имена доступны в `pg_timezone_names`.

## Core Examples

<!-- check:read -->
```sql
SELECT TIMESTAMP '2024-03-01 00:15+06' AS naive,
       TIMESTAMPTZ '2024-03-01 00:15+06' AS instant,
       TIMESTAMP '2024-03-01 00:15' AT TIME ZONE 'Asia/Omsk' AS from_local;
```

```text
2024-03-01 00:15:00 │ 2024-02-29 18:15:00+00 │ 2024-02-29 18:15:00+00
```

<!-- check:read -->
```sql
SELECT t AT TIME ZONE 'Asia/Omsk' AS omsk, t AT TIME ZONE 'UTC' AS utc,
       (t AT TIME ZONE 'Asia/Omsk')::date AS local_day
FROM (VALUES (TIMESTAMPTZ '2024-02-29 19:00+00')) AS v(t);
```

```text
2024-03-01 01:00:00 │ 2024-02-29 19:00:00 │ 2024-03-01
```

## Logical Model

Сначала укажи, что означает вход: известный момент или показание часов конкретного места. Чтобы получить календарную дату региона из момента, сначала перейди к местным полям, затем отбрось время. Обратная задача требует правил региона именно для данной даты. `time with time zone` без даты не моделирует историю сезонных смещений.

## Counterexamples and Anti-Patterns

`created_at::date` на `timestamptz` зависит от сессии. В сравнении с `DATE '2024-03-01'` полночь тоже трактуется через зону сеанса. Даже если в текущем окружении результат верен, пользователь с другой настройкой может увидеть другую выборку.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-05) · [Документация](91-further-reading.md#sources)
