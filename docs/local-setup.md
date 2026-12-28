# PostgreSQL и pgAdmin из репозитория

Эта инструкция для работы с файлами курса, `psql` и pgAdmin. Чтобы просто решать задания, [скачай тренажёр](../README.md#скачать-и-начать). В [лаборатории](../course/labs/README.md) есть отдельный вариант для нескольких сеансов и опытов с данными.

## Запуск

Нужен локальный Docker с Compose, поддерживающим `--wait`. Из корня проекта в Linux или WSL:

```bash
cp -n .env.example .env
./scripts/smoke.sh
```

В PowerShell:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
./scripts/smoke.ps1
```

Скрипт запускает [два сервиса](../docker-compose.yml), ждёт готовности PostgreSQL и проверяет данные под `sql_student`. Порты привязаны к `127.0.0.1`. Значения в [.env.example](../.env.example) предназначены только для личного стенда. Не публикуй его в сеть.

Открой [pgAdmin](http://127.0.0.1:5050). С исходными настройками вход `student@example.com` / `student`. Выбери **SQL Learn PostgreSQL → Databases → sql_learn → Tools → Query Tool**. Или запусти клиент в терминале:

```bash
docker exec -it sql-learn-postgres psql -X -U sql_student -d sql_learn
```

В новом подключении:

```sql
SET search_path TO pg_catalog, academy;
SET TIME ZONE 'UTC';
SELECT current_user, current_database(), count(*) AS products FROM products;
```

Ожидаются `sql_student`, `sql_learn`, `18`. Последнее число — количество товаров. [Карта 17 таблиц](../db/README.md) поможет найти исходные столбцы и связи. Если роль, база или результат отличаются, проверь `docker compose ps`, `docker compose logs postgres`, локальный `.env` и версию существующего тома. Не отправляй пароли или содержимое `.env` вместе с диагностикой.

## Данные и остановка

`academy` доступна ученику на чтение. Для создания объектов и записи предназначена `sandbox`. С модуля 08 следуй [протоколу лаборатории](../course/labs/README.md). Повышенные права для решения обычных упражнений не нужны.

`docker compose down` остановит стенд и сохранит тома. Инициализация из `db/init/` происходит только при пустом каталоге данных. [Полный сброс](../scripts/reset-db.sh) удаляет и `sandbox`, и данные pgAdmin. Сначала сохрани ценную работу и проверь восстановление. Для проверки новой версии курса используй [одноразовый экземпляр](../infra/README.md).

## Условия для своего редактора

Показать пустой шаблон SQL с условиями в комментариях:

```bash
scripts/gen-submission.py course/module-01/lesson-01-select-core/practices/practice-01.md --stdout
```

Без `--stdout` скрипт создаёт локальный файл в `submissions/` рядом с практикой. Каталог игнорируется Git. Условия меняются только в Markdown. Генератор откажется затирать отличающийся непустой файл, даже если работа состоит только из комментариев. Для сдачи в тренажёре перенеси текст каждого ответа в редактор соответствующего задания.

## Проверка материалов

Нужны Bash и Python 3.10+. Достаточно стандартной библиотеки Python. Первую команду можно выполнить без Docker. Для двух следующих необходим запущенный стенд.

```bash
./scripts/check-course.sh --static --pristine
./scripts/check-course.sh
./scripts/check-coverage.sh 03
```

Статическая проверка охватывает ссылки, разделы, комплектность, нумерацию условий и список разрешённых запросов. `--pristine` дополнительно проверяет индекс Git на пути личных файлов. Полный прогон сверяет с PostgreSQL вывод размеченных выборок, числовые примеры, факты карточек и различающие случаи. Последняя команда проверяет данные только для модуля 03. Проверки не исполняют работы учеников, эксперименты с записью, блокировками и восстановлением БД.

[Учебный стандарт](../course/academic-standards.md) · [Покрытие понятий](../course/concept-coverage-policy.md) · [Подготовка урока](../course/templates/lesson-workflow.md) · [Источники](../course/reference-library.md) · [Правила преподавателя](../AGENTS.md)
