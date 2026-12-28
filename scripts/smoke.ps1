$ErrorActionPreference = "Stop"

$sqlPath = Join-Path $PSScriptRoot "smoke.sql"
$previousEncoding = $OutputEncoding
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    $OutputEncoding = [System.Text.UTF8Encoding]::new($false)

    Write-Host "Starting or refreshing containers..."
    docker compose up -d --wait
    if ($LASTEXITCODE -ne 0) { throw "docker compose up failed" }

    docker compose ps
    if ($LASTEXITCODE -ne 0) { throw "docker compose ps failed" }

    Write-Host "Running SQL smoke checks..."
    Get-Content $sqlPath -Raw -Encoding UTF8 | docker exec -i -e "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=15s" sql-learn-postgres psql -X -v ON_ERROR_STOP=1 -U sql_student -d sql_learn
    if ($LASTEXITCODE -ne 0) { throw "SQL smoke checks failed" }

    Write-Host "Smoke check complete."
} finally {
    $OutputEncoding = $previousEncoding
    Pop-Location
}
