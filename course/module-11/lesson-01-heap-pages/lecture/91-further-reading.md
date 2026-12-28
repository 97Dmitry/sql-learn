# Дальнейшее чтение

## Long Read

Проследи по схеме страницы путь от адреса элемента к телу версии. Изучи, когда HOT превращает исходный элемент в перенаправление, а когда удалить версию мешает старый снимок.

## Sources

- [PostgreSQL 18 · `storage-page-layout`](https://www.postgresql.org/docs/18/storage-page-layout.html)
- [PostgreSQL 18 · `storage-toast`](https://www.postgresql.org/docs/18/storage-toast.html)
- [PostgreSQL 18 · `storage-vm`](https://www.postgresql.org/docs/18/storage-vm.html)
- [PostgreSQL 18 · `storage-hot`](https://www.postgresql.org/docs/18/storage-hot.html)
- [PostgreSQL 18 · `ddl-system-columns`](https://www.postgresql.org/docs/18/ddl-system-columns.html)
- [PostgreSQL 18 · `functions-admin`](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18 · `monitoring-stats`](https://www.postgresql.org/docs/18/monitoring-stats.html)

## Self-Study Prompts

Как проверить гипотезу, что основной расход при выдаче списка документов приходится на чтение больших тел? Продумай два контракта выдачи и способ отделить передачу клиенту от чтения страниц.

[К оглавлению](README.md)
