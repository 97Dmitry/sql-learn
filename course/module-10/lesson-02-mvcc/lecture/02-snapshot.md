# Опыт с двумя снимками

Подготовка в A, в новом свободном объекте:

```sql
BEGIN;
CREATE TABLE sandbox.rate10(id integer PRIMARY KEY, rate integer NOT NULL);
INSERT INTO sandbox.rate10 VALUES (1,120);
SELECT id,rate FROM sandbox.rate10;
COMMIT;
```

Заранее приготовь чтение `SELECT id,rate,xmin,xmax,ctid FROM sandbox.rate10 WHERE id=1;`. В A отправь `BEGIN ISOLATION LEVEL REPEATABLE READ;`, затем чтение. В B открой обычный блок, проверь `120`, выполни `UPDATE sandbox.rate10 SET rate=130 WHERE id=1 RETURNING id,rate,xmin,xmax,ctid;`. До фиксации B повтори чтение в A. Затем B делает `COMMIT`, A читает снова, завершает блок `ROLLBACK` и читает в новом снимке.

## Core Examples

У A последовательно `120,120,120,130`. В B уже до фиксации доступно `130`. Сравни прежде всего `id,rate`: конкретные XID и адреса зависят от состояния сервера. В том же снимке у старой версии может измениться диагностическое поле `xmax`. Для объяснения распиши «кто создал версию», «когда зафиксировал», «когда A взял снимок».

<!-- check:read -->
```sql
WITH s AS (SELECT pg_current_snapshot() AS v)
SELECT pg_typeof(v),pg_snapshot_xmin(v)<=pg_snapshot_xmax(v) AS bounds_ok,
       pg_typeof(pg_current_xact_id_if_assigned()) FROM s;
```

```text
pg_snapshot │ t │ xid8
```

## Advanced Notes

Текст снимка `xmin:xmax:xip_list` описывает верхнеуровневые транзакции. Ниже `xmin` транзакции уже завершились к моменту снимка, не обязательно успешно. Начиная с `xmax` изменения других транзакций еще невидимы. Между ними список указывает продолжающиеся транзакции. Это границы типа `xid8`, не заголовок версии. Вызов `pg_current_xact_id_if_assigned()` не требует выдачи XID читателю и может вернуть `NULL`.

Для координации у работающей транзакции есть виртуальный идентификатор. В `pg_locks` поле `virtualtransaction` описывает владельца или просителя блокировки, `virtualxid` — ее цель, когда блокируется именно виртуальная транзакция. Пример различает их на собственной записи.

<!-- check:read -->
```sql
SELECT locktype,mode,granted,virtualtransaction=virtualxid AS own_target
FROM pg_locks WHERE pid=pg_backend_pid() AND locktype='virtualxid' AND mode='ExclusiveLock';
```

```text
virtualxid │ ExclusiveLock │ t │ t
```

## Hidden Pitfalls

Логически устаревшая для нового читателя версия еще нужна старому. После исчезновения последнего препятствия очистка становится возможной, но страницы не обязаны тут же уменьшиться или вернуться ОС. Отсутствие изменений приложением не гарантирует отсутствие дисковых записей: чтение может выставлять служебные биты видимости.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-02) · [Документация](91-further-reading.md#sources)
