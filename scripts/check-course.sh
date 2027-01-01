#!/usr/bin/env bash
# Полная проверка целостности учебных материалов.
#
#   1. ссылки и якоря во всех md-файлах курса;
#   2. состав лекций, заголовки, примеры, самопроверка и источники;
#   3. каталог, перекрестные ссылки и целостность условий в шаблонах;
#   4. контрольные выборки и их результаты, отпечатки опытов с записью;
#   5. утверждения справочных карточек на живом стенде;
#   6. числовые примеры лекций против фактических данных;
#   7. различающая мощность датасета (нет ли слепых зон).
#
# Прогонять после любой правки db/init/*.sql, лекций или карточек.
# Код возврата: 0 — все чисто, 1 — есть провалившиеся проверки.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FAILED=0
steps=7
catalog_args=()
example_args=()
for flag in "$@"; do
    case "$flag" in
        --static) steps=4; example_args=(--static) ;;
        --pristine) catalog_args=(--pristine) ;;
        *) echo "usage: $0 [--static] [--pristine]" >&2; exit 2 ;;
    esac
done

run_sql() {
    local label="$1" file="$2" out rc
    echo "$label"
    out=$(docker exec -i -e PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=15s" \
          "${COURSE_CONTAINER:-sql-learn-postgres}" psql -X -v ON_ERROR_STOP=1 -U sql_student -d sql_learn \
          < "$SCRIPT_DIR/$file" 2>&1)
    rc=$?
    if [ "$rc" -ne 0 ]; then
        printf '%s\n' "$out" >&2
        FAILED=1
    else
        printf '%s\n' "$out" | grep -E 'NOTICE|подтверждены' || true
    fi
}

echo "[1/$steps] Ссылки и якоря"
"$SCRIPT_DIR/check-links.py" || FAILED=1

echo
echo "[2/$steps] Структура лекций"
python3 "$SCRIPT_DIR/test-lecture-structure.py" -q || FAILED=1
"$SCRIPT_DIR/check-lecture-structure.py" || FAILED=1

echo
echo "[3/$steps] Каталог и условия практик"
python3 "$SCRIPT_DIR/test-practice.py" -q || FAILED=1
python3 "$SCRIPT_DIR/test-variants.py" -q || FAILED=1
python3 "$SCRIPT_DIR/test-skills.py" -q || FAILED=1
python3 "$SCRIPT_DIR/test-projects.py" -q || FAILED=1
python3 "$SCRIPT_DIR/check-catalog.py" "${catalog_args[@]}" || FAILED=1
echo
echo "[4/$steps] Контрольные выборки и отпечатки лекционных опытов"
python3 "$SCRIPT_DIR/check-lecture-examples.py" "${example_args[@]}" || FAILED=1
python3 "$SCRIPT_DIR/test-lecture-labs.py" -q || FAILED=1
python3 "$SCRIPT_DIR/check-lecture-labs.py" --static || FAILED=1
python3 "$SCRIPT_DIR/test-infrastructure.py" -q || FAILED=1
python3 "$SCRIPT_DIR/check-infrastructure.py" --static || FAILED=1
if [ "$steps" -eq 7 ]; then
    echo
    run_sql "[5/7] Утверждения справочных карточек" check-reference-facts.sql
    echo
    run_sql "[6/7] Числовые примеры лекций" check-lecture-figures.sql
    echo
    run_sql "[7/7] Различающая мощность датасета" check-dataset-coverage.sql
fi

echo
if [ "$FAILED" -ne 0 ]; then
    echo "ПРОВЕРКА НЕ ПРОЙДЕНА."
    exit 1
fi
if [ "$steps" -eq 4 ]; then
    echo "Статическая проверка пройдена. Запросы в PostgreSQL не выполнялись."
else
    echo "Проверка пройдена."
fi
