# Профиль клиента и емкость пула

## Syntax and Forms

Пример секции клиентского `~/.pg_service.conf` для сервера с TLS и доверенным корнем. В учебной изоляции такого адреса и сертификата нет.

```text
[reporting]
host=db.example.org
port=5432
dbname=shop
user=report_api
sslmode=verify-full
sslrootcert=/etc/reporting/ca.pem
connect_timeout=5
application_name=reports
```

Имя секции выбирают, например, `psql -X 'service=reporting'`. У `verify-ca` проверяется цепочка без проверки имени. `prefer` допускает переход к открытому TCP. У Unix-сокета `sslmode` игнорируется. Секрет не помещают в URI, репозиторий или журналы. Для `passfile` поля — `host:port:database:user:password`, выбирается первая подходящая строка, в Unix файл должен быть закрыт для группы и остальных (обычно `0600`).

## Advanced Notes

Отдельное серверное подключение занимает процесс и ресурсы. Сложи максимумы всех пулов по экземплярам приложений и парам «база/роль», фоновые задания с обычными соединениями и прямые подключения; оставь резерв восстановления и администрирования. Клиентская очередь требует дедлайна и метрики времени ожидания.

## Core Examples

<!-- check:read -->
```sql
WITH capacity(max_conn,reserved,other,instances,per_pool) AS (VALUES (100,8,10,4,22),(100,8,10,4,16))
SELECT per_pool, max_conn - reserved - other - instances * per_pool AS remaining
FROM capacity ORDER BY per_pool;
```

```text
16 │ 18
22 │ -6
```

## Hidden Pitfalls

При привязке сервера лишь на время транзакции следующий запрос может получить другую сессию. Постоянные `SET`, временные объекты между транзакциями, сеансовые advisory locks и `LISTEN` требуют отдельной оценки. Для транзакционного контекста предпочтителен `SET LOCAL` внутри транзакции. Возможность подготовленных запросов зависит от протокола и версии пула.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-02) · [Документация](91-further-reading.md#sources)
