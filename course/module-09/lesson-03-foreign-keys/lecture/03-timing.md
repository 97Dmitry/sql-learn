# Что значит отложить проверку

## Logical Model

`DEFERRABLE` разрешает выбрать момент, `INITIALLY DEFERRED` задает начальный режим до конца транзакции. Для немедленного FK проверка относится к команде. При автокоммите перенос до конца той же команды не помогает вставить отсутствующего родителя следующей командой.

```sql
BEGIN;
CREATE TABLE sandbox.batch (id int PRIMARY KEY);
CREATE TABLE sandbox.part (
    id int PRIMARY KEY, batch_id int NOT NULL,
    CONSTRAINT part_batch FOREIGN KEY (batch_id) REFERENCES sandbox.batch
      DEFERRABLE INITIALLY DEFERRED
);
INSERT INTO sandbox.part VALUES (7,5);
SELECT p.id FROM sandbox.part p LEFT JOIN sandbox.batch b ON b.id=p.batch_id
WHERE b.id IS NULL;
INSERT INTO sandbox.batch VALUES (5);
SET CONSTRAINTS sandbox.part_batch IMMEDIATE;
ROLLBACK;
```

## Core Examples

Внутри транзакции видна временно неполная партия с деталью 7. После исправления смена режима проходит. В отдельном опыте установи точку сохранения и попробуй переключиться до добавления партии: ошибка `23503` возникнет уже на переключении. Восстановись к точке, проверь данные и исправь причину.

## Hidden Pitfalls

Указывай схему в `SET CONSTRAINTS` при нашем `search_path`. Одно имя может соответствовать нескольким ограничениям в схеме. Откладывать `CHECK` таким способом нельзя. Для циклических ссылок между двумя таблицами второй ключ часто добавляют через `ALTER TABLE` после создания обеих (09.05).

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-03) · [Документация](91-further-reading.md#sources)
