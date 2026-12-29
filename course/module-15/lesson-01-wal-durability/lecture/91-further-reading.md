# Дополнительное чтение и документация

## Когда несколько транзакций используют один сброс WAL

В разделе об асинхронной фиксации проследи, кто сбрасывает WAL и как на задержку влияет `wal_writer_delay`. Затем прочитай о групповой фиксации в разделе о настройке WAL. Нарисуй две последовательности событий для трёх транзакций: сначала все три ждут общего сброса, затем одна получает ответ раньше. Какие данные может потерять каждая из них при аварии? Для каких служебных команд второй вариант невозможен и почему?

## Источники

- [PostgreSQL 18 · Позиции вставки, записи и сброса WAL](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-BACKUP)
- [PostgreSQL 18 · Принцип опережающей записи WAL](https://www.postgresql.org/docs/18/wal-intro.html)
- [PostgreSQL 18 · Надёжность записи на носитель](https://www.postgresql.org/docs/18/wal-reliability.html)
- [PostgreSQL 18 · Контрольные точки и объём журнала](https://www.postgresql.org/docs/18/wal-configuration.html)
- [PostgreSQL 18 · Асинхронная фиксация и исключения](https://www.postgresql.org/docs/18/wal-async-commit.html)
- [PostgreSQL 18 · Параметры WAL и восстановления](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [PostgreSQL 18 · Настройки отправителя и резервного сервера](https://www.postgresql.org/docs/18/runtime-config-replication.html)
- [PostgreSQL 18 · Тип pg_lsn и арифметика позиций](https://www.postgresql.org/docs/18/datatype-pg-lsn.html)
- [PostgreSQL 18 · Представления статистики и смысл счётчиков](https://www.postgresql.org/docs/18/monitoring-stats.html)
- [Postgres Pro · Журнал предзаписи](https://postgrespro.ru/docs/postgresql/18/wal-intro)

## Как отличить рост объёма записей от удержания старых файлов

Нагрузка приложения не изменилась, но `pg_wal` стал занимать больше места. Как отличить рост числа полных образов от задержки удаления старых сегментов? Какие показатели объяснят увеличение времени контрольной точки?

[К оглавлению](README.md)
