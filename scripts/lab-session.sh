#!/usr/bin/env bash
# Именованный клиент для изолированного экземпляра. Не запускает файлы сдачи.
set -euo pipefail
case "${1:-}" in
    A|B|observer) name="course-$1" ;;
    *) echo 'Использование: bash scripts/lab-session.sh A|B|observer' >&2; exit 2 ;;
esac
if [[ ! -t 0 || ! -t 1 ]]; then
    echo 'Нужен интерактивный терминал. Сценарии выполняются по шагам.' >&2
    exit 2
fi
options='-c statement_timeout=60s -c lock_timeout=8s -c idle_in_transaction_session_timeout=180s -c TimeZone=UTC -c search_path=pg_catalog,academy'
if [[ $1 == observer ]]; then
    options+=' -c default_transaction_read_only=on'
fi
exec docker exec -it --user postgres -e "PGAPPNAME=$name" -e "PGOPTIONS=$options" \
  sql-learn-lab-postgres psql -X -P pager=off -v ON_ERROR_STOP=1 -U sql_student -d sql_learn
