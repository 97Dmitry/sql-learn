# Уровни, применение и возврат

## Definitions

У параметра есть действующее значение, источник и момент применения. `boot_val` — встроенное исходное значение, `reset_val` — к чему вернет RESET именно в текущей сессии. `sourcefile` и `sourceline` могут быть недоступны обычной роли. Не пытайся получить полный конфиг под повышенными правами: он может содержать секреты.

## Syntax and Forms

`SHOW work_mem` выводит форматированное значение. Для сопоставления параметров удобно ограничить список:

```sql
SELECT name, setting, unit, context, source, reset_val, pending_restart
FROM pg_settings
WHERE name IN ('shared_buffers','work_mem','hash_mem_multiplier','maintenance_work_mem',
               'effective_cache_size','checkpoint_timeout','max_wal_size','wal_level')
ORDER BY name;
```

## Core Examples

<!-- check:read -->
```sql
SELECT name, context, unit FROM pg_settings
WHERE name IN ('shared_buffers','work_mem','checkpoint_timeout','wal_level') ORDER BY name;
```

```text
checkpoint_timeout │ sighup │ s
shared_buffers │ postmaster │ 8kB
wal_level │ postmaster │ ∅
work_mem │ user │ kB
```

## Logical Model

У администратора `postgresql.conf` с подключаемыми файлами читается до `postgresql.auto.conf`, куда пишет `ALTER SYSTEM`. Указанный при старте параметр `-c` приоритетнее конфигурационных файлов. У сеансовых параметров могут быть переопределения для базы, роли и их пары при новом входе, клиента и SQL-сеанса. `SET ROLE` заново настройки входа не загружает.

| `context` | Граница применения |
| --- | --- |
| `internal` | Менять обычной настройкой нельзя |
| `postmaster` | Новый запуск сервера |
| `sighup` | Перечитывание конфигурации |
| `backend`, `superuser-backend` | Для файловой правки — новое подключение после перечитывания; возможны параметры старта клиента с учетом прав |
| `user`, `superuser` | Допускают изменение в сеансе с соответствующим правом |

`pg_reload_conf()` под управлением оператора сигнализирует перечитать файлы. Успешная отправка сигнала не подтверждает применение всех значений. Проверяют ошибки `pg_file_settings`, логи, `pending_restart` и фактическую настройку у целевого клиента. `ALTER SYSTEM` пишет вне транзакции, не выполняется внутри ее блока и может быть запрещен. Для отката восстанови прежний источник, в том числе удаление конкретного переопределения, затем пройди ту же границу применения.

## Counterexamples and Anti-Patterns

Изменение через `SET` в живом подключении к пулу может достаться следующему клиенту. Для опыта пользователя с разрешенным параметром проверь до и после:

```sql
SHOW work_mem;
BEGIN;
SET LOCAL work_mem = '2MB';
SHOW work_mem;
ROLLBACK;
SHOW work_mem;
```

Первое и третье значение должны совпасть, даже если локальная настройка уже равнялась исходной. `SET LOCAL` теряет действие и при COMMIT.

## Чтение параметра внутри запроса

`current_setting('имя')` возвращает действующее в данном сеансе значение **текстом**. Если параметр неизвестен, это ошибка. Для необязательной настройки `current_setting('имя', true)` вместо ошибки возвращает SQL `NULL`. Второй аргумент не меняет параметр и не дает дополнительных прав.

<!-- check:read -->
```sql
SELECT current_setting('TimeZone'), pg_typeof(current_setting('work_mem')),
       current_setting('academy.undefined_parameter', true) IS NULL;
```

```text
UTC │ text │ t
```

Для контроля сравниваем сеанс в UTC и заведомо отсутствующий на чистом стенде параметр. Формат `work_mem` может включать суффикс единицы, поэтому прямое приведение строки к `integer` ненадежно. Для расчетов используй `pg_size_bytes` для подходящих строк размера либо пару `setting` и `unit` из `pg_settings`. Не сравнивай форматированные размеры лексикографически.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-04) · [Документация](91-further-reading.md#sources)
