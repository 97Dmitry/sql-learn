#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_PATH="$SCRIPT_DIR/smoke.sql"

# docker compose ищет конфиг в текущем каталоге, поэтому скрипт обязан сам
# перейти в корень репозитория: иначе запуск из любого другого места падает
# с "no configuration file provided: not found".
cd "$SCRIPT_DIR/.."

echo "Starting or refreshing containers..."
docker compose up -d --wait

echo
echo "Compose status:"
docker compose ps

echo
echo "Running SQL smoke checks..."
docker exec -i -e PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=15s" \
    sql-learn-postgres psql -X -v ON_ERROR_STOP=1 -U sql_student -d sql_learn < "$SQL_PATH"

echo
echo "Smoke check complete."
