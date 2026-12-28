#!/usr/bin/env bash
# Проверка различающей мощности датасета для темы конкретного модуля.
#
# Входное условие урока: пока метрики темы не заведены и не зеленые, тема не
# обеспечена данными, и ошибка ученика в ней останется невидимой.
#
#   scripts/check-coverage.sh        — все метрики
#   scripts/check-coverage.sh 03     — только метрики модуля 03
#
# Код возврата пробрасывается от psql: 0 — покрыто, ненулевой — есть слепые зоны
# либо для модуля вообще не заведено метрик.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODULE="${1:-all}"

# Один прогон, а не два: раньше запрос выполнялся дважды — сначала ради вывода
# через grep, затем ради кода возврата. Кроме лишней работы это давало два источника
# правды, которые могли разойтись при правке.
out=$(docker exec -i -e PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=15s" \
      "${COURSE_CONTAINER:-sql-learn-postgres}" psql -X -v ON_ERROR_STOP=1 -v "module=$MODULE" \
      -U sql_student -d sql_learn < "$SCRIPT_DIR/check-dataset-coverage.sql" 2>&1)
rc=$?

if [ "$rc" -ne 0 ]; then
    printf '%s\n' "$out" >&2
else
    printf '%s\n' "$out" | grep -E 'NOTICE' || true
fi
exit "$rc"
