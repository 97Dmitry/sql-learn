# SQL Learn · PostgreSQL 18

[![CI](https://github.com/97Dmitry/sql-learn/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/97Dmitry/sql-learn/actions/workflows/ci.yml) &nbsp; [Русский](README.md) · [15-second demo](docs/images/join-demo.gif) · [Architecture diagrams](trainer/ARCHITECTURE.md#где-выполняется-код) · [Build from source](#build-from-source)

SQL Learn is an offline SQL course built around a 17-table online store. You start with a product query, investigate double-counted revenue and eventually test whether two sessions can publish the same financial report twice.

**15 modules · 104 lessons · 1,281 exercises.** The [syllabus](course/00-overview.md), [lessons](course/module-01/lesson-01-select-core/lecture/README.md) and interface are in Russian. This guide translates the controls you need for both demos.

**[Windows x64](https://github.com/97Dmitry/sql-learn/releases/latest/download/sql-learn.exe)** · **[Linux x64](https://github.com/97Dmitry/sql-learn/releases/latest/download/sql-learn)** · [SHA-256 checksums](https://github.com/97Dmitry/sql-learn/releases/latest/download/SHA256SUMS) · [All release files](https://github.com/97Dmitry/sql-learn/releases/latest)

[Version 1.3.0](https://github.com/97Dmitry/sql-learn/releases/tag/v1.3.0) gives [module 01](course/module-01/README.md) seven lessons, each with its own practice, for a total of 116 exercises. Before upgrading, export your profile through **Настройки → Скачать копию** (Settings → Download a copy). Module 01 starts fresh because its exercise IDs have changed meaning. Progress in modules 02–15, personal lessons and settings carry over. The original `profile.json` stays intact. New changes go to `profile-v2.json`.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/trainer-dark.png">
  <img src="docs/images/trainer-light.png" width="100%" alt="SQL Learn warm-up: exercise and product schema on the left, SQL editor and five result rows on the right">
</picture>

## Run the course

On Windows, run `sql-learn.exe` (unsigned). On Linux, run `chmod +x sql-learn` followed by `./sql-learn`. Keep the process running. The app opens in your browser. If it does not open, copy the entire URL from the terminal into Chrome or Edge. Keep that URL private: it grants access to your profile for this session.

The executable includes the course, editor, fonts and PGlite. The first query runs in a browser worker. You can study, execute SQL and save progress offline without an account or a database installation.

Try the warm-up: find the five cheapest products priced **at least 60**. Press `Ctrl+Enter` to run the query, then **Проверить** (Check). Look for the product priced exactly 60.

## Demo 1: Two bills, three tags and three totals

**[Watch the demo](docs/images/join-demo.gif)** or reproduce it in the app:

1. Press `Ctrl+K`. Paste `Как проверить смысл суммы` into the search box and open [the matching chapter](course/module-03/lesson-03-cardinality/lecture/02-double-count.md) in lesson 03.03.
2. Click **В редактор** (Open in editor) on the first example. Press `Ctrl+Enter`. Both bills are for 40. Joining each bill to three tags produces six rows, so `SUM(amount)` returns **240**. `SUM(DISTINCT amount)` counts the shared amount once and returns **40**.
3. Replace the example with this independent check on the original bills and run it again:

```sql
SELECT count(*) AS bills, sum(amount) AS total
FROM (VALUES (1,40),(2,40)) AS bill(id,amount);
```

The result is **2 bills, total 80**. Each bill ID must contribute once, even when two bills have the same amount. Close the example and the chapter. Your warm-up query and its results are still there. The [browser test](trainer/tests/demo.mjs) verifies all three totals and the return to the workspace.

## Demo 2: Verify three PostgreSQL sessions

With Docker running locally, click **Docker** next to the exercise, then **Запустить в Docker** (Start in Docker). You can use it from the first lesson. The Docker lab runs PostgreSQL 18 with persistent storage. The main editor and local result checks still use PGlite. The databases start with the [same fixtures](db/init/) and evolve independently.

Run `SELECT pg_backend_pid();` in **Сеанс A** and **Сеанс B**. Keep both sessions open. In **Наблюдатель** (Observer), run:

```sql
SELECT application_name, pid, usename
FROM pg_stat_activity
WHERE datname = current_database()
  AND application_name IN ('course-A', 'course-B', 'course-observer')
ORDER BY application_name COLLATE "C";
```

Expect three distinct process IDs under `sql_student`. Match them to the session badges before experimenting with locks. The [Docker test](trainer/tests/lab.mjs) checks all three against the server.

<details>
<summary>See the observer's result in a running lab</summary>

![PostgreSQL lists three different backend PIDs for course-A, course-B and course-observer](docs/images/lab-sessions.png)

</details>

Prefer `psql`? The [standalone Compose lab](https://github.com/97Dmitry/sql-learn/releases/latest/download/sql-learn-lab.zip) works without the app. The [recovery, replica promotion and PostgreSQL 17 → 18 migration exercises](course/labs/infrastructure.md) run separately from source on disposable containers. These single-host experiments cannot establish resilience to host loss.

## Engineering notes

- **Runtime boundaries.** A [Go executable](trainer/cmd/sql-learn/main.go) serves a React and CodeMirror client over loopback. Follow a query through the [browser worker](trainer/src/entities/database/model/postgres.worker.ts) or the [Docker session manager](trainer/internal/lab/manager.go). The [runtime diagram](trainer/ARCHITECTURE.md#где-выполняется-код) shows which state survives a restart.
- **Concurrent edits.** If two tabs edit the same profile, a stale save receives `409 Conflict`. The tab keeps unsaved changes available for export. See the [sequence diagram](trainer/ARCHITECTURE.md#две-вкладки-сохраняют-разные-версии), [profile store](trainer/internal/profile/store.go) and [failure tests](trainer/internal/profile/store_test.go).
- **SQL completions.** Accept `SELECT` with `Tab`, `Enter` or a click. Start a new statement with `s` or `S` to see it move up the list. The [editor](trainer/src/features/editor/lib/completion.ts) uses SQL context and local selection counts for SQL words, functions, tables and columns. Aliases, sandbox names and query text stay out of those counts. **Настройки → Сбросить рейтинг подсказок** (Settings → Reset completion ranking) clears only the counters.
- **Result checks.** The trainer checks 669 result sets across 589 exercises, including 13 for the [financial reporting project](docs/capstone.md). The [comparator](trainer/src/entities/course/model/offline.ts) checks column names, multiplicities, `NULL` and required ordering. [Build-time checks](scripts/offline.py) bind the criteria to the exercise text and seed data. A matching result on these fixtures earns no automatic credit and cannot establish correctness on other inputs.
- **Evidence.** The [course audit](docs/course-audit.md) covers data quality and negative controls. Of 396 reviewed lecture queries, 393 share expectations between PostgreSQL and PGlite. [Three session and connection checks](docs/trainer-audit.md) have environment-specific expectations.
- **Privacy.** Drafts and progress live in a local profile. Optional review through [Codex CLI](trainer/internal/tutor/) requires internet access and authentication. The app shows what will be sent and asks for confirmation. Treat profile exports as private. They do not back up the Docker volume.

## Build from source

From the repository root on Linux x64 or WSL, use Go 1.25+, Python 3.10+ and Node.js with npm (tested with Node 26).

```bash
cd trainer
go mod download
npm ci --ignore-scripts
npm run build
mkdir -p bin
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -buildvcs=false -ldflags='-s -w' -o bin/sql-learn ./cmd/sql-learn
./bin/sql-learn
```

The Go build embeds the generated web assets. Repeat both build steps after changing the course or UI. The local binary reports `0.0.0-dev`.

## Reproduce the checks

In `trainer/`, with the binary built above:

```bash
npm run test:offline
npm run test:completion
npm run demo
npm run test:examples
```

The last three commands use a local Chromium browser and temporary profiles. Set `CHROMIUM` if the browser is outside the usual paths. To exercise the Docker demo as well, run `SQLLEARN_TEST_DOCKER_UI=1 go test -count=1 -run '^TestDockerBrowser$' ./internal/lab` with local Docker available. The test creates and removes its own lab.

From the repository root, `./scripts/check-course.sh --static --pristine` checks the course structure, links, catalog and reviewed query list without a running database. See the [verification guide](docs/verification.md) for the live PostgreSQL suite and [GitHub Actions](.github/workflows/ci.yml) for the Linux and Windows builds.
