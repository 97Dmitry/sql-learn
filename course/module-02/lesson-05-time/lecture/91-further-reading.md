# Дополнительное чтение

## Явный часовой пояс в календарных расчётах

В приложении о неоднозначном местном времени проследи, как PostgreSQL выбирает смещение весной и осенью. Для `date_add`, `date_trunc` и `generate_series` с аргументами типа `timestamptz` найди параметр часового пояса. Какая настройка используется, если его опустить?

## Расписание в день перевода часов

Занятие проходит каждое воскресенье в Нью-Йорке в 02:30. Составь расписание на 3, 10 и 17 марта 2024 года по двум правилам: при отсутствии такого времени занятие отменяют или переносят на час вперёд. Для каждого занятия укажи местное время и момент по UTC. Какие данные понадобятся, чтобы повторить расчёт для другого года?

## Источники

- [PostgreSQL 18 · Типы даты и времени](https://www.postgresql.org/docs/18/datatype-datetime.html)
- [PostgreSQL 18 · Операции с датами и временем](https://www.postgresql.org/docs/18/functions-datetime.html)
- [PostgreSQL 18 · Чтение настроек сеанса](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18 · Несуществующее и неоднозначное местное время](https://www.postgresql.org/docs/18/datetime-invalid-input.html)
- [PostgreSQL 18 · Функции, возвращающие набор строк](https://www.postgresql.org/docs/18/functions-srf.html)
- [PostgreSQL 18 · Форматирование значений](https://www.postgresql.org/docs/18/functions-formatting.html)
- [PostgreSQL 18 · Справочник часовых поясов](https://www.postgresql.org/docs/18/view-pg-timezone-names.html)

[К оглавлению](README.md)
