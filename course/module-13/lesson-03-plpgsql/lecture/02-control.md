# Циклы и накопление результата

## Logical Model

В `IF … THEN … ELSIF … ELSE … END IF;` выполняется ветка с первым истинным условием. Для неизвестного входа нужна явная политика. Цикл `LOOP … EXIT WHEN условие; … END LOOP;` требует доказуемой границы. `FOR v IN 1..n LOOP … END LOOP;` обходит целые, `FOR r IN SELECT … LOOP` — строки. `CONTINUE` переходит к следующей итерации.

```sql
BEGIN;
CREATE FUNCTION sandbox.preview(p_max integer)
RETURNS TABLE(step integer, marker text) LANGUAGE plpgsql AS $body$
BEGIN
  IF p_max IS NULL OR p_max NOT BETWEEN 0 AND 5 THEN
    RAISE EXCEPTION 'Неверная граница' USING ERRCODE = '22023';
  END IF;
  FOR i IN 1..p_max LOOP
    step := i; marker := 'row'; RETURN NEXT;
  END LOOP;
  RETURN QUERY SELECT p_max+1, 'end'::text;
END;
$body$;
SELECT p.step,p.marker FROM sandbox.preview(2) p ORDER BY p.step;
ROLLBACK;
```

При 2 ждём `(1,row),(2,row),(3,end)`, при 0 — только `(1,end)`. При выходных параметрах `RETURN NEXT;` сохраняет их текущие значения: перезаписывай каждое поле, иначе останется значение прошлой итерации. `RETURN;` завершает генерацию; в скалярной функции `RETURN expr;` передает значение немедленно.

## Advanced Notes

PL/pgSQL накапливает набор `RETURN NEXT/QUERY` до возврата клиенту, при нехватке памяти может использовать диск. Для большой выгрузки это не обещание потока. Статический запрос внутри функции может получить кэшируемый план; тестировать надо разные ветви и размеры входа.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-03) · [Документация](91-further-reading.md#sources)
