# Почему ссылка на родителя допускает цикл

## Definitions

В модели «одна строка — один узел» непустой `parent_id` задаёт одно ребро **от узла к родителю**. `NULL` обозначает корень. Для конечного леса с несколькими возможными корнями нужно, чтобы из каждого узла переходы по родителям в конце концов привели к корню. Если нужен ровно один корень, это ещё одно требование.

## Counterexamples and Anti-Patterns

Рассмотри три независимых вопроса: существует ли родитель, не совпадает ли он с ребёнком и нельзя ли вернуться в исходный узел через несколько переходов. Выполни по шагам в [свободной песочнице](../../../labs/README.md):

```sql
BEGIN;
CREATE TABLE sandbox.folder09 (
    id integer PRIMARY KEY,
    parent_id integer REFERENCES sandbox.folder09(id),
    CHECK (parent_id <> id)
);
INSERT INTO sandbox.folder09 VALUES (10,NULL), (20,10), (30,10), (40,NULL);
UPDATE sandbox.folder09 SET parent_id = 20 WHERE id = 10;
SELECT id, parent_id FROM sandbox.folder09 ORDER BY id;
ROLLBACK;
```

Команда `UPDATE 1` успешна. Узлы 10 и 20 ссылаются на существующие **разные** строки. У 30 родитель 10; начиная с 30, мы попадём в цикл, но к самому 30 не вернёмся. У 40 нет родителя: `CHECK` получил неизвестный результат и пропустил строку. Отложенный FK тоже принял бы этот граф при фиксации: ни одной недостающей цели нет.

## Logical Model

Определим отношение достижимости через **одно или больше** рёбер. При переходе по родителю сохраняем номер исходного узла. Участник цикла — тот, для кого достижим он сам.

<!-- check:read -->
```sql
WITH RECURSIVE nodes(id,parent_id) AS (
    VALUES (10,20), (20,10), (30,10), (40,NULL)
), reach(origin,ancestor) AS (
    SELECT id, parent_id FROM nodes WHERE parent_id IS NOT NULL
    UNION
    SELECT r.origin, n.parent_id
    FROM reach r JOIN nodes n ON n.id = r.ancestor
    WHERE n.parent_id IS NOT NULL
)
SELECT n.id, count(r.ancestor) AS reachable,
       count(*) FILTER (WHERE r.ancestor = n.id) > 0 AS on_cycle
FROM nodes n LEFT JOIN reach r ON r.origin = n.id
GROUP BY n.id ORDER BY n.id;
```

```text
10 │ 2 │ t
20 │ 2 │ t
30 │ 2 │ f
40 │ 0 │ f
```

У четырёх узлов не больше 16 разных пар. При повторе пары `UNION` не добавляет её в следующий шаг. Если добавить к паре растущую глубину, доказательство теряется. Если начать с `(id,id)`, каждый узел окажется достижимым из себя за ноль шагов, и проверка потеряет смысл. Сравни с [обходом с сохранением пути](../../../module-06/lesson-04-graph-search/lecture/README.md): там важно, **как** пришли в узел.

## Hidden Pitfalls

Проверку всего графа нельзя надёжно спрятать в функцию внутри `CHECK`. Изменение другой строки не заставит PostgreSQL заново проверить прежнюю. Обнаружить нарушение на снимке при чтении полезно, но для запрета записи надо ещё выбрать момент проверки, обработать массовую команду и исключить несовместимые одновременные изменения. Это отдельный [опыт 13.05](../../../module-13/lesson-05-triggers/lecture/03-forest.md).

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-03) · [Документация](91-further-reading.md#sources)
