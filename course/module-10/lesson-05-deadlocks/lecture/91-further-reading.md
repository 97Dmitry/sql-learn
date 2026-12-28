# Дальнейшее чтение

## Long Read

Прочти о влиянии `deadlock_timeout` на `log_lock_waits`. Сравни частоту дорогой проверки и задержку сообщения о долгом ожидании; не меняй глобальные значения на учебном стенде.

## Sources

- [PostgreSQL 18 · `explicit-locking`](https://www.postgresql.org/docs/18/explicit-locking.html)
- [PostgreSQL 18 · `runtime-config-locks`](https://www.postgresql.org/docs/18/runtime-config-locks.html)
- [PostgreSQL 18 · `runtime-config-client`](https://www.postgresql.org/docs/18/runtime-config-client.html)
- [PostgreSQL 18 · `errcodes-appendix`](https://www.postgresql.org/docs/18/errcodes-appendix.html)
- [PostgreSQL 18 · `mvcc-serialization-failure-handling`](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html)

## Self-Study Prompts

Построй граф из трех участников, чей порядок на двух типах ресурсов локально согласован, но глобально приводит к циклу.

[К оглавлению](README.md)
