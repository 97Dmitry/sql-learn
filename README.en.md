# SQL Learn · an interactive PostgreSQL 18 course

In the first lesson, you’ll select two columns from an online store’s suppliers table. Later, you’ll join tables, calculate revenue and check whether a report counts the same payment more than once.

**[Download for Windows x64](https://github.com/97Dmitry/sql-learn/releases/latest/download/sql-learn.exe)** · **[Download for Linux x64](https://github.com/97Dmitry/sql-learn/releases/latest/download/sql-learn)** · [15-second demo](docs/images/join-demo.gif) · [Русский](README.md)

The **lessons and interface are in Russian**. One download includes the course, SQL editor and practice database. You can study offline without an account or a separate PostgreSQL installation.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/trainer-dark.png">
  <img src="docs/images/trainer-light.png" width="100%" alt="SQL Learn warm-up with the exercise and product columns on the left, the query and five result rows on the right">
</picture>

**15 modules · 104 lessons · 1,281 exercises** &nbsp; [Syllabus](course/00-overview.md) · [First lesson](course/module-01/lesson-01-select-core/lecture/README.md) · [SQL reference](course/reference/README.md)

## Try the first exercise

1. On Windows, run `sql-learn.exe`. On Linux, run `chmod +x sql-learn`, then `./sql-learn`. Leave the program running.
2. Your browser opens **Разминка** (Warm-up). If you’re new to SQL, start with the [suppliers example](course/module-01/lesson-01-select-core/lecture/00-orientation.md). Try selecting two columns from a table. Choose **К практике** (Practice) for the first exercise or open the lesson in the **Теория** (Theory) tab once you’re there.
3. If you know `SELECT`, try the warm-up. Edit the sample query to find the five cheapest products **priced at 60 or above**. For products with the same price, sort by `product_id` in ascending order. Keep the same columns in the same order. Press `Ctrl+Enter`, then choose **Проверить** (Check).

## How the lessons work

- **Experiment with examples.** Select **В редактор** (Open in editor) above a query in a lesson. Change a condition and see which rows disappear. The example opens separately so your draft stays intact.
- **Look things up as you type.** `Ctrl+Space` suggests column names, `F1` explains the SQL under the cursor and `Ctrl+K` searches the course.
- **Check your work.** In [589 exercises](trainer/README.md#локальная-сверка), local checks flag differences in columns, rows or ordering. Drafts and revision history stay on your computer. You can also connect [Codex](trainer/README.md#проверка-через-codex) for a detailed review.

## Three problems from the course

**Double counting after a join.** Two bills of 40 each have three tags apiece. Joining the bills to their tags produces six rows, so `SUM(amount)` returns 240. Both bills have the same amount, so `SUM(DISTINCT amount)` adds it just once and returns 40.

<details>
<summary>Try the JOIN example and verify the total of 80</summary>

Press `Ctrl+K`, open lesson `03.03` and select the [third chapter](course/module-03/lesson-03-cardinality/lecture/02-double-count.md). Click **В редактор** above the first query, then press `Ctrl+Enter` to see `240` and `40`. Replace the example with this query against the original bills and run it again:

```sql
SELECT count(*) AS bills, sum(amount) AS total
FROM (VALUES (1,40),(2,40)) AS bill(id,amount);
```

You get **2 bills totaling 80**. Each bill has its own ID even though the amounts match.

</details>

**Lock waits.** In the [PostgreSQL lab](course/labs/README.md), you can start two transactions and see which session holds a lock.

<details>
<summary>Open two sessions and an observer in Docker</summary>

Start Docker locally. In SQL Learn, choose **Настройки → Лаборатория Docker → Запустить в Docker** (Settings → Docker lab → Start in Docker). Run `SELECT pg_backend_pid();` in **Сеанс A** and **Сеанс B**. Keep both sessions open and run this in **Наблюдатель** (Observer):

```sql
SELECT application_name, pid, usename
FROM pg_stat_activity
WHERE datname = current_database()
  AND application_name IN ('course-A', 'course-B', 'course-observer')
ORDER BY application_name COLLATE "C";
```

Check that each session has a distinct process ID (PID) and that each PID matches the one shown in the lab. Now you can [observe a lock wait](course/labs/README.md#как-подтвердить-ожидание).

![Three PostgreSQL sessions in the observer panel](docs/images/lab-sessions.png)

</details>

**Reconciling an order report.** If one order is a cent over and another is a cent short, the total still looks right. In the [final project](course/module-15/lesson-08-capstone/lecture/README.md), you’ll reconcile orders, payments and refunds against source documents, then test what happens when two people publish the same report at once.

---

[User guide](trainer/README.md) · [Database schema](db/README.md) · [Build from source](trainer/README.md#сборка-из-исходников) · [Architecture](trainer/ARCHITECTURE.md) · [Project documentation](docs/README.md) · [Roadmap (in Russian)](docs/roadmap/README.md)
