# Настройка входа в браузере (Supabase)

Фронтенд уже полностью готов к работе в браузере и на ПК. Чтобы авторизация в обычном браузере через бота `@DatingWave_bot` работала с базой данных:

## 1. Создайте таблицы для входа
Откройте **Supabase Dashboard → SQL Editor** и выполните SQL из файла:
`supabase/sql/browser_auth.sql`

## 2. Задеплойте функции `browser-auth` и обновлённый `telegram-webhook`
1. В **Edge Functions** создайте (или обновите) функцию `browser-auth` из файла `supabase/functions/browser-auth/index.ts`.
   - **Verify JWT**: **ВЫКЛЮЧИТЬ** (`--no-verify-jwt`), так как функция сама выдаёт JWT.
2. Обновите функцию `telegram-webhook` из файла `supabase/functions/telegram-webhook/index.ts` (теперь она обрабатывает `/start auth_...` и нажатие кнопки «Подтвердить вход»).
   - **Verify JWT**: **ВЫКЛЮЧЕН** (`--no-verify-jwt`).

## 3. Проверьте секреты Edge Functions
Откройте **Supabase Dashboard → Edge Functions → Secrets**:
- `WAVE_JWT_SECRET` — уже задан (общий секрет с `telegram-auth` и `report-notify`).
- `BOT_TOKEN`, `APP_URL`, `TG_WEBHOOK_SECRET` — уже заданы.
- `ALLOWED_ORIGINS` — укажите через запятую адреса, с которых открывается сайт в браузере (для вашего проекта: `https://sanya-zhulik.github.io,https://ais-dev-wi24bk7dquyewqokik54o4-510002486454.europe-west2.run.app,https://ais-pre-wi24bk7dquyewqokik54o4-510002486454.europe-west2.run.app`).
- `SUPABASE_URL` и `SUPABASE_SERVICE_ROLE_KEY` — доступны автоматически во всех Edge Functions Supabase.
