# Wave — Telegram Mini App & Web App (Документация проекта и БД)

Документ содержит актуальную карту архитектуры **Wave** (клиент на Vanilla HTML/CSS/JS + PWA и внешний backend на **Supabase**) по состоянию на текущую кодовую базу и схему PostgreSQL.

---

## 1. Общая архитектура

- **Платформа:** единый клиент работает в двух режимах:
  - **Telegram Mini App** (`window.Telegram.WebApp.initData`).
  - **Браузер / Desktop / PWA** (`manifest.webmanifest`, `sw.js`), с адаптивной вёрсткой для планшетов и ПК (боковая панель навигации на ширине `>= 960px`, центрированные модалки/экраны, клавиатурные шорткаты).
- **Фронтенд:** Vanilla HTML / CSS / JS (без фреймворков), сборка и dev-сервер через **Vite** (`vite.config.ts` отдаёт `/js/`, `/css/`, `/seasonal/` с `Cache-Control: no-store` в dev и копирует `js/`, `images/`, `seasonal/`, `icons/`, `manifest.webmanifest`, `sw.js` в `dist/`).
- **Бэкенд:** Внешний проект **Supabase** (`PostgreSQL` + `PostgREST` + `Storage` + `Realtime` + `Edge Functions` + `pg_cron` + `pg_net` + `Vault`).
  - **Project Ref:** `jutfmqseclffgyfchiqv`
  - **URL:** `https://jutfmqseclffgyfchiqv.supabase.co`
  - **Клиентский доступ:** лёгкий `fetch`-клиент в `js/supabase.js`; библиотека `@supabase/supabase-js@2.45.4` (UMD через `cdn.jsdelivr.net`) грузится **лениво только при подключении Realtime** к таблице `notifications`.
  - **Безопасность:** публичный `anon`-ключ вшит в `js/supabase.js`; доступ к данным обеспечивается **RLS** и кастомными **HS256 JWT** от Edge Functions `telegram-auth` и `browser-auth`.

---

## 2. Авторизация (Mini App и браузер → Supabase JWT)

Оба сценария выдают единый HS256 JWT (`role: "authenticated"`, `aud: "authenticated"`, `sub: String(tg_id)`, TTL **1 час**), подписанный `WAVE_JWT_SECRET`. В PostgreSQL текущий пользователь определяется через `public._me()` (`nullif(auth.jwt() ->> 'sub', '')::bigint`). `js/supabase.js` обновляет JWT за 2 минуты до истечения и передаёт новый токен в `client.realtime.setAuth(token)`.

### Вариант A: Telegram Mini App (`telegram-auth`)
1. `Supa.login()` берёт `window.Telegram.WebApp.initData` и отправляет `POST` в Edge Function **`telegram-auth`**.
2. `telegram-auth` проверяет подпись `HMAC-SHA256` (`BOT_TOKEN`), свежесть `auth_date` и возвращает `{ token, tg_id }`.

### Вариант Б: Обычный браузер / PWA (`browser-auth` + `telegram-webhook`)
1. При нажатии «Войти через Telegram» клиент вызывает `POST /functions/v1/browser-auth` (`{ action: "start" }`).
2. `browser-auth` генерирует код `auth_<token>`, записывает challenge в `public.browser_auth_challenges` (`status = 'pending'`, TTL **5 мин**) и возвращает `botUrl` (`https://t.me/DatingWave_bot?start=auth_...`).
3. Пользователь открывает бота → **`telegram-webhook`** находит активный challenge и отправляет в Telegram inline-кнопки `ba_ok:<code>` / `ba_no:<code>`.
4. При подтверждении `telegram-webhook` переводит строку в `status = 'confirmed'` и сохраняет `tg_id`, `tg_username`, `tg_first_name`.
5. Клиент каждые 2 секунды опрашивает `browser-auth` (`{ action: "poll", code }`). После подтверждения функция атомарно переводит challenge в `consumed`, создаёт **30-дневную сессию** в `public.browser_sessions` (в БД хранится только `SHA-256` хэш `token_hash`), возвращает `browser_token` (сохраняется в `localStorage` под ключом `wave_browser_session`), `user` и рабочий 1-часовой JWT.
6. При следующих запусках и обновлении токена `Supa.login()` вызывает `{ action: "refresh", browser_token }` (скользящее продление `expires_at` на +30 дней и обновление `last_seen`/данных `tg_username` из `profiles`).
7. Выход из аккаунта (`Supa.logoutBrowser()`) вызывает `{ action: "logout", browser_token }` (удаляет сессию из `browser_sessions`) и очищает локальное состояние.

---

## 3. Структура базы данных (PostgreSQL / Supabase)

На схеме `public` включён event trigger **`rls_auto_enable()`** — для любой новой таблицы автоматически включается RLS.

### Основные и служебные таблицы

| Таблица | Назначение | Колонки, ограничения и особенности | RLS и политики |
|---|---|---|---|
| **`profiles`** | Анкеты пользователей | `tg_id` (`bigint` PK), `name` (2–20 симв.), `age` (18–99), `gender` (`male`/`female`), `looking` (`male`/`female`/`any`), `city` (2–40 симв.), `city_key`, `lat`, `lon`, `geog` (`extensions.geography(Point, 4326)`), `intents` (`text[]`, ≤ 5 из 10 допустимых), `bio` (≤ 300), `photo_path` (`CHECK (tg_id < 0 OR photo_path IS NOT NULL) NOT VALID`), `tg_username` (≤ 64), `is_hidden` (`bool`, def `false`), `premium_until` (`timestamptz`), `is_incognito` (`bool`, def `false`), поля серий «На волне» (`streak_count`, `streak_best`, `last_streak_date`, `daily_actions_date`, `daily_swipes_count`, `timezone`, `timezone_updated_at`, `freezes_left`, `freezes_refreshed_at`, `lost_streak_count`, `streak_lost_at`, `streak_push_date`), `last_seen_at`, `created_at`, `updated_at`, `fillfactor = 80`. Триггеры `profiles_city_guard`, `profiles_premium_guard`, `profiles_z_geog_sync` | RLS **включён**. Политики для `public`: `SELECT`, `INSERT`, `UPDATE` только своей строки (`(auth.jwt() ->> 'sub')::bigint = tg_id`). Изменение `premium_until` и полей серий клиентом заблокировано триггером `profiles_premium_guard`. Удаление — через RPC `delete_my_account()` |
| **`cities`** | Справочник городов | `key` (`text` PK), `name`, `lat`, `lon`, `region`, `population`, `geonameid` | RLS **включён**. Политика `cities are public`: `SELECT` для `anon, authenticated` (`true`) |
| **`waves`** | Лайки и активные волны | `id` (`bigint` PK), `from_id`, `to_id` (`CHECK (from_id <> to_id)`, `UNIQUE (from_id, to_id)`, FK → `profiles ON DELETE CASCADE`), `message` (≤ 200), `status` (`pending` / `matched` / `declined` / `ended`), `created_at`, `resolved_at`. При мэтче обе направленные строки имеют статус `matched`; лимит слотов (`3`) защищён `pg_advisory_xact_lock` | RLS **включён**, публичных политик нет — все операции идут через `SECURITY DEFINER` RPC |
| **`passes`** | Пропуски в ленте (TTL 2 дня) | `user_id`, `target_id` (PK `(user_id, target_id)`, FK → `profiles ON DELETE CASCADE`), `created_at` | RLS **включён**, политик нет. Запись, откат и сброс идут через `SECURITY DEFINER` RPC (`pass_profile`, `unpass_profile`, `reset_my_passes`) |
| **`profile_views`** | Просмотры анкет для «Пульса» (TTL 14 дней) | `viewer_id`, `target_id`, `view_day` (PK `(viewer_id, target_id, view_day)`, `CHECK (viewer_id <> target_id)`, FK → `profiles ON DELETE CASCADE`), `lingered` (`bool`), `opened_photo` (`bool`), `created_at` | RLS **включён**, политик нет — запись и чтение только через `SECURITY DEFINER` RPC (`track_profile_views`, `my_profile_pulse`) |
| **`notifications`** | Внутренние и push-события (**Realtime**) | `id` (`bigint` PK), `user_id` (FK → `profiles ON DELETE CASCADE`), `kind` (`like` / `match` / `ended`), `data` (`jsonb`), `created_at`, `read_at`, `pushed_at`. Триггер `trg_push_notification` | RLS **включён**. Политика `own notifications`: `SELECT` для `authenticated` (`user_id = sub`). Изменения — через RPC |
| **`blocks`** | Чёрный список | `user_id`, `target_id` (PK `(user_id, target_id)`, FK → `profiles ON DELETE CASCADE`), `created_at` | RLS **включён**. Политика `blocks_own`: `ALL` для `public` (`user_id = _me()`) |
| **`reports`** | Жалобы на анкеты | `id` (`bigint` serial PK), `from_user`, `target_user` (оба FK → `profiles ON DELETE CASCADE`), `reason`, `details`, `created_at`. Триггер `trg_reports_notify_admin` | RLS **включён**, прямая вставка закрыта (миграция `001_security_and_cleanup.sql`); отправка идёт только через `SECURITY DEFINER` RPC `report_user()` с дедупликацией (24ч) и лимитом (5/ч) |
| **`browser_auth_challenges`** | Одноразовые коды входа для браузера | `code` (`text` PK), `status` (`pending` / `confirmed` / `consumed` / `cancelled`), `tg_id`, `tg_username`, `tg_first_name`, `created_at`, `expires_at`, `confirmed_at` | RLS **включён**, доступ `anon`/`authenticated` отозван (`ALL` только у `service_role`) |
| **`browser_sessions`** | Долгие браузерные сессии (30 дней) | `id` (`uuid` PK), `token_hash` (`unique`), `tg_id`, `tg_username`, `tg_first_name`, `created_at`, `last_used_at`, `expires_at` | RLS **включён**, доступ `anon`/`authenticated` отозван (`ALL` только у `service_role`) |
| **`premium_orders`** | История выдач и будущих оплат Premium | `id` (`bigint` PK), `tg_id` (FK → `profiles ON DELETE CASCADE`), `plan`, `days`, `source`, `provider_charge_id` (`UNIQUE`), `amount`, `currency`, `status`, `starts_at`, `ends_at`, `created_at` | RLS **включён**, доступ `anon`/`authenticated` отозван (запись только через `grant_premium()` из `service_role` / SQL) |
| **`private_config`** | Служебный key-value конфиг | `key` (`text` PK), `value` (`text`) | RLS **включён**, публичных политик нет |
| **`_push_backup`** | Резервная/служебная таблица определений | `created_at` (`timestamptz`), `definition` (`text`) | RLS **включён**, публичных политик нет |

### Индексы (основные)
- **`profiles`:** `idx_profiles_city_key` (`WHERE NOT is_hidden`), `idx_profiles_city_discover` (`(city_key, gender, looking, last_seen_at DESC) WHERE NOT is_hidden AND lat IS NOT NULL`), `idx_profiles_discover_active` (`(gender, looking, age, last_seen_at DESC) WHERE NOT is_hidden`), `idx_profiles_intents_gin` (`GIN (intents)`), `idx_profiles_lat_lon` (`WHERE NOT is_hidden AND lat IS NOT NULL`), `idx_profiles_geog_gist` (`GIST (geog) WHERE NOT is_hidden AND geog IS NOT NULL`), `idx_profiles_photo_path`.
- **`waves`:** `waves_from_id_to_id_key`, `idx_waves_from_to`, `idx_waves_to_from`, `idx_waves_matched_from` / `idx_waves_matched_to` (`WHERE status = 'matched'`), `idx_waves_to_status`, `waves_from_idx`, `waves_to_idx`.
- **`passes` / `profile_views`:** `idx_passes_created_at`, `idx_passes_user_target_created`, `idx_profile_views_target_day`, `idx_profile_views_day`.
- **`notifications`:** `notifications_user_idx`, `idx_notifications_user_id_desc`, `idx_notifications_user_unread` (`WHERE read_at IS NULL`), `idx_notifications_kind_created`, `idx_notifications_like_pending_push` (`WHERE kind = 'like' AND pushed_at IS NULL AND read_at IS NULL`), `idx_notifications_like_pushed` (`WHERE kind = 'like' AND pushed_at IS NOT NULL`).
- **`blocks`:** `idx_blocks_user_target`, `idx_blocks_target_user`.
- **`browser_auth_challenges` / `browser_sessions` / `reports`:** `idx_browser_auth_challenges_expires`, `idx_browser_auth_challenges_pending_created` (`(created_at DESC) WHERE status = 'pending'`), `idx_browser_sessions_tg_id`, `idx_browser_sessions_expires`, `browser_sessions_token_hash_key`, `idx_reports_from_target_created`, `idx_reports_from_created`, `idx_reports_target_user`.

---

## 4. SQL-функции и RPC

Все бизнес-операции вызываются клиентом через `POST /rest/v1/rpc/<fn>` (`Supa.rpc(...)`).

### Клиентские RPC-функции (`SECURITY DEFINER`)
- **`discover(p_intent, p_same_city, p_limit, p_offset, p_age_min, p_age_max, p_only_with_bio)`**
  - Возвращает таблицу: `id`, `name`, `age`, `gender`, `city`, `intents`, `shared`, `bio`, `photo_path`, `score`, `distance_km`, `zone`, `last_seen_at`, `is_premium` (`limit <= 50`).
  - Проверяет взаимный `gender`/`looking`, фильтры, исключает `is_hidden`, активных невидимок (`is_incognito AND premium_until > now()`), двусторонние `blocks`, активные `passes` (за последние 2 дня) и любые `waves`.
  - Отбирает анкеты **каскадом по зонам** (`0` = свой город через `idx_profiles_city_discover`, `1` ≤ 60 км, `2` ≤ 150 км, `3` ≤ 300 км через PostGIS `ST_DWithin` + GiST-индекс `idx_profiles_geog_gist`, `4` > 300 км) с ранним выходом, как только набрано `p_limit` анкет; внутри каждой зоны ранжирует по эшелонам (`rank_tier`: `3` = жёсткий активный буст, `2` = живые <30д с общими интересами, `1` = живые <30д без общих интересов, `0` = неактивные >30д), а затем по `score DESC, last_seen_at DESC` (`score = shared * 20 + activity_bonus(<24ч:+24, <3д:+16, <7д:+8, <30д:0, >30д:-40) + premium_bonus(+10) - least(age_diff * 0.5, 5)`).
  - *Важно:* `tg_username` в `discover` **не отдаётся**.
- **`touch_last_seen()`** — обновляет `last_seen_at = now()`, если прошло ≥ 4 минут (клиент также дросселирует вызов до 1 раза в 5 мин + при сохранении профиля).
- **`pass_profile(p_target)`** — upsert в `passes` с обновлением `created_at = now()`.
- **`unpass_profile(p_target)`** — серверный откат пропуска (Undo) из `passes` (**только для активного Premium**).
- **`reset_my_passes()`** — удаляет все записи текущего пользователя из `passes` (**только для активного Premium**, иначе `premium_required`).
- **`set_incognito(p_on)`** — включает/выключает режим невидимки (`is_incognito`, только для активного Premium; запрещено включать во время активного буста — `boost_active`).
- **`activate_boost()`** — запускает жёсткий буст анкеты на **30 минут** (**1 раз в 24 часа**, только для активного Premium; запрещено при `is_hidden` или `is_incognito`).
- **`wave_status()`** — возвращает `{ used, max, is_premium, premium_until, is_incognito, streak_count, streak_done_today, boost_until, boost_started_at, boost_next_at, boost_views, incoming, unread }` (взаимные активные слоты: `5` для Premium / `3` для остальных).
- **`send_wave(p_to, p_message)`** — обрезает сообщение до 200 символов, блокирует пару через `pg_advisory_xact_lock`, возвращает `{ result: 'sent' | 'matched' | 'liked_no_slot' | 'liked_target_full' | 'exists' | 'blocked' | 'invalid', streak }`.
- **`respond_wave(p_wave_id, p_accept)`** — принять или отклонить входящий лайк; возвращает `{ result: 'matched' | 'declined' | 'no_slots' | 'target_full' | 'gone' | 'blocked', streak }`.
- **`end_wave(p_other)`** — переводит активную пару в `ended`, уведомляет собеседника (`kind = 'ended'`), возвращает `{ result: 'ended' | 'gone' }`.
- **`my_matches()`** — активные взаимные волны: `id`, `name`, `age`, `city`, `photo_path`, **`tg_username`**, `matched_at`, `is_premium`.
- **`my_incoming()`** — входящие `pending`-лайки (без заблокированных): `wave_id`, `id`, `name`, `age`, `city`, `intents`, `shared`, `bio`, `photo_path`, `message`, `created_at`, `is_premium`.
- **`my_notifications(p_limit, p_before)`** — до 100 последних уведомлений (`id`, `kind`, `data`, `created_at`, `is_read`) с курсором `p_before`.
- **`mark_notifications_read(p_ids)`** (также есть алиас **`consume_notifications(p_ids)`**) — ставит `read_at = now()` для переданных `id`.
- **`clear_notifications()`** — удаляет **прочитанные** уведомления (`read_at IS NOT NULL`) текущего пользователя.
- **`block_user(p_target)`** — добавляет в `blocks` и удаляет все `waves` между пользователями.
- **`unblock_user(p_target)`**, **`my_blocked_users()`** — удаление из ЧС и список заблокированных.
- **`report_user(p_target, p_reason, p_details)`** — сохраняет жалобу в `reports` (с дедупликацией 24ч и лимитом 5 жалоб/ч; запускает триггер уведомления админа).
- **`track_profile_views(p_items)`** — пакетная запись до 30 просмотров анкет (`target_id`, `lingered`, `opened_photo`) за 1 запрос с дедупликацией 1 зритель/день.
- **`my_profile_pulse()`** — возвращает статистику профиля за 7 дней (детальная аналитика — только для активного **Wave Premium**: `locked: false`, `views_today`, `views_7d`, `views_prev_7d`, `lingered_7d`, `photo_opens_7d`, `likes_7d`, `likes_prev_7d`, `matches_7d`, `viewer_age_min`, `viewer_age_max`, `top_intent`, `city_percentile`, `daily_views`; для Free возвращает `locked: true`).
- **`sync_timezone(p_tz)`** — сохраняет IANA-таймзону пользователя для расчёта локальных суток серии (с защитой: смена не чаще раза в 24ч и проверка смещения ≤ +14ч).
- **`my_streak()`** — возвращает статус личной серии «На волне» (`streak_count`, `streak_best`, `done_today`, `daily_actions`, `daily_goal`, `freezes_left`, `freeze_pending`, `can_restore`, `lost_streak_count`, `restore_until`, `timezone`).
- **`delete_my_account()`** — удаляет `browser_sessions`, `browser_auth_challenges`, `notifications`, `profile_views`, `passes`, `blocks`, `waves`, `profiles` пользователя (`reports` удаляются каскадом `ON DELETE CASCADE`). После RPC клиент очищает файлы в Storage.

### Внутренние и dev-функции
- `_me()`, `_city_key(t)`, `_active_count(p_user)`, `_is_premium(p_user)`, `_notify(p_user, p_kind, p_data)`, `wave_max_slots([p_user])` (`3` / `5` для Premium), `wave_pass_ttl()` (`2 days`), `grant_premium(...)` (идемпотентная серверная выдача подписки), `rls_auto_enable()`.
- Dev-утилиты: `dev_fake_waves(p_me, p_n)`, `dev_fake_accept(p_me)`, `dev_reset(p_me)`, `dev_set_premium(p_me, p_days)`, `dev_set_streak(p_me, p_days, p_done_today, p_freezes, p_lost)`.
- `cleanup_old_notifications()` — старая триггерная функция (сам триггер снят, очистка переведена на `pg_cron`).

### Прямые REST-запросы к таблицам (через RLS)
- `GET /rest/v1/profiles?tg_id=eq.{tg_id}&select=...` — загрузка своего профиля (`Supa.loadProfile()`).
- `POST /rest/v1/profiles?on_conflict=tg_id` (`Prefer: resolution=merge-duplicates,return=minimal`) — создание/сохранение профиля (`Supa.saveProfile()`).
- `PATCH /rest/v1/profiles?tg_id=eq.{tg_id}` — обновление `tg_username` (`setUsername`) и `is_hidden` (`setHidden`).
- `GET /rest/v1/cities?select=name,region,population&order=population.desc.nullslast&limit=2000` — загрузка справочника городов по `anon`.

---

## 5. Триггеры, Realtime и фоновые задачи (`pg_cron` и `Vault`)

- В **`vault.decrypted_secrets`** хранятся `wave_notify_url` (URL Edge Function `notify`) и `wave_notify_secret` (соответствует `NOTIFY_SECRET`).
- **Realtime:** таблица **`notifications`** добавлена в публикацию `supabase_realtime`. На клиенте `Supa.subscribeNotifications()` подписывается на `INSERT` с фильтром `user_id=eq.{tg_id}`, при сворачивании вкладки отключает сокет через 10 секунд простоя и переключается на адаптивный поллинг (120с при активном Realtime, 30с без него).

### Триггеры
1. **`profiles_city_guard`** (`BEFORE INSERT OR UPDATE ON profiles` → `_profile_city_guard()`):
   - При изменении `city` проверяет наличие города в `cities` по `_city_key(city)` (иначе ошибка `unknown_city` / `23514`, кроме тестовых `tg_id < 0`), нормализует `city`, `city_key`, `lat`, `lon`.
2. **`trg_push_notification`** (`AFTER INSERT ON notifications` → `_push_notification()`):
   - Игнорирует `user_id < 0`.
   - Для всех событий (`like`, `match`, `ended`) сразу проставляет `pushed_at = now()` и асинхронно отправляет Telegram-пуш в `notify` через `pg_net` (для `like` добавляет `count: 1`).
3. **`trg_reports_notify_admin`** (`AFTER INSERT ON reports` → `_push_report_to_admin()`):
   - Берёт `wave_notify_secret` из Vault и асинхронно через `net.http_post` вызывает Edge Function `report-notify` (`from_user`, `target_user`, `reason`, `details`). Ошибки HTTP не блокируют вставку жалобы.

### Активные задачи `pg_cron`
| `jobname` | Расписание | Функция | Назначение |
|---|---|---|---|
| **`wave-hourly-cleanup`** | `15 * * * *` | `wave_cleanup()` | Удаляет `passes` старше 2 дней, `profile_views` старше 14 дней, старые `notifications` (`like` > 2ч/6ч, `match`/`ended` > 7д) и просроченные `browser_auth_challenges` / `browser_sessions` (дублирующая `wave-cleanup` снимается миграцией `001_security_and_cleanup.sql`) |
| **`wave-streak-cron`** | `0 * * * *` | `process_streak_cron()` | Почасовая проверка серий по локальному времени: в 21:00 пуш об угрозе серии (`streak_risk`), в 10:00 авто-заморозка (`streak_frozen`) или оффер восстановления за 35 ★ (`streak_lost`), плюс ежемесячное пополнение 2 заморозок Premium |

---

## 6. Supabase Edge Functions (Deno) и Secrets

В Supabase развёрнуты **5 Edge Functions** (у всех включён `--no-verify-jwt`, так как функции сами проверяют подпись/секрет):

| Функция | Код в репо | Проверка доступа | Назначение |
|---|---|---|---|
| **`telegram-auth`** | `supabase/functions/telegram-auth/index.ts` | Проверка `initData` по `BOT_TOKEN` | Выдаёт Wave JWT (1ч) для Telegram Mini App |
| **`browser-auth`** | `supabase/functions/browser-auth/index.ts` | CORS (`APP_URL`, `ALLOWED_ORIGINS` с поддержкой wildcard `https://*.domain`) + rate-limit `start` + challenge/token | `start` (код на 5 мин с защитой от флуда), `poll` (30-дневный `browser_token` + JWT), `refresh` (скользящее продление сессии + приоритет актуального `tg_username` из `profiles`), `logout` |
| **`telegram-webhook`** | `supabase/functions/telegram-webhook/index.ts` | Заголовок `x-telegram-bot-api-secret-token` (`TG_WEBHOOK_SECRET`) | Команды бота `@DatingWave_bot`: `/start` (`auth_...` с inline-кнопками подтверждения/отмены браузерного входа `ba_ok:`/`ba_no:`, `ref_...`, `invite`), `/open`, `/app`, `/invite`, `/rules`, `/help`, `/support` |
| **`notify`** | `supabase/functions/notify/index.ts` | Заголовок `x-notify-secret` (`NOTIFY_SECRET`, `timingSafeEqual`) | Отправляет Telegram-пуши (`like`, `match`, `ended`, `streak_risk`, `streak_frozen`, `streak_lost`) с кнопкой `web_app` (`APP_URL`) и таймаутом 8с; игнорирует `user_id < 0`, штатно обрабатывает `403` при блокировке бота |
| **`report-notify`** | `supabase/functions/report-notify/index.ts` | Только `x-notify-secret` (`NOTIFY_SECRET`) от триггера БД `trg_reports_notify_admin` | Загружает профили нарушителя и отправителя, считает жалобы, скачивает фото цели из bucket `avatars` и шлёт отчёт админу (`ADMIN_TG_ID`) через `sendPhoto` / `sendMessage` |

**Секреты в Supabase Dashboard (`Edge Functions → Secrets`):** `BOT_TOKEN`, `WAVE_JWT_SECRET`, `NOTIFY_SECRET`, `APP_URL`, `TG_WEBHOOK_SECRET`, `ADMIN_TG_ID`, `ALLOWED_ORIGINS` (плюс системные `SUPABASE_URL` и `SUPABASE_SERVICE_ROLE_KEY`).

---

## 7. Supabase Storage (`avatars`) и обработка фото

- **Bucket:** `avatars` (**приватный**).
- **Путь файла:** `{tg_id}/{uuid}.jpg` (`Content-Type: image/jpeg`, `Cache-Control: 3600`). Политика Storage разрешает доступ к своей папке `(storage.foldername(name))[1] = sub`.
- **Замена/удаление:** после успешного `saveProfile()` удаляется предыдущий `photo_path`; при удалении аккаунта клиент чистит текущий `photo_path` и legacy `{tg_id}/avatar.jpg`.
- **Подписанные ссылки:** только временные **Signed URLs** (1 час) через `Supa.signedUrl(path)` или пакетный `Supa.signedUrls(paths)` с клиентским TTL-кэшем `signedUrlCache` (`expiresIn - 300s`).
- **Подготовка фото на клиенте (`js/landing.js`):** интерактивный кроппер под формат **4:5** (`#photoCropModal`) + сжатие на Canvas до макс. ширины `820px` и целевого веса `<= 170 KB` (мин. качество JPEG `0.68`).

---

## 8. Структура фронтенда, темы, PWA и сезонный модуль

| Путь | Назначение |
|---|---|
| `index.html` | Разметка всех экранов (`landing`, 7 шагов регистрации, `screen-done`, `screen-feed`, `screen-waves`, `screen-notifs`, `screen-about`, `screen-rules`, `screen-settings`, `screen-premium`), глобальный оверлей подсказок `#feedOnboard`, модалки (вход в браузере, кроппер 4:5, редактирование полей профиля, превью карточки, меню жалобы/ЧСа, установка PWA), глобальные SVG `<defs>` и стартовый сплэш |
| `js/telegram.js` | Мост с Telegram WebApp (`ready`, `expand`, `requestFullscreen` на мобильных ≥ 8.0, `disableVerticalSwipes`, `--safe-top`/`--safe-bottom`, хаптик, `BackButton`), определение режима `isMiniApp` / `isBrowser` / `isAndroid`, управление **8 цветовыми палитрами** (6 базовых: `Wave`, `Ocean`, `Sunset`, `Emerald`, `Amber`, `Graphite` + 2 Premium: `Onyx`, `Aurora`) и **тёмной/светлой темой** (`wave_theme`, `wave_palette`, `<meta name="theme-color">`) |
| `js/supabase.js` | Клиент `Supa`: JWT-сессии для Mini App и браузера, `browser-auth`, REST/RPC-обёртки, Storage (upload/delete/signedUrls + `signedUrlCache`), `touchLastSeen`, `syncTimezone`, `myStreak`, ленивая загрузка SDK и подписка на Realtime |
| `js/landing.js` | Лендинг (включая превью-колоду на десктопе), регистрация, 7-дневный кэш городов, кроппер 4:5 и сжатие фото, модалка браузерного входа (`@DatingWave_bot`), экран профиля с редактированием полей, индикатор огонька серии, «Статистика за неделю» (для Premium) и `show()` |
| `js/feed.js` | Лента анкет с жестами и клавиатурным управлением, оптимизированный Android touch-пайплайн, колокольчик уведомлений в шапке, фильтры (вкл. Premium-невидимку и сброс пропусков), мультиинтересный подбор вопросов (`ICEBREAKERS`), Undo последнего пропуска (Premium), пошаговое обучение и spotlight-подсказки (`#feedOnboard`), «Волны» (вкладки `Активные` / `Лайки`, `personPreviewModal`), мэтч-оверлей с конфетти, предзагрузка до 2 следующих фото, пауза Realtime в фоне и адаптивный поллинг |
| `js/nav.js` | Боковое меню (выдвижное на мобильных / закреплённое на ПК `>= 960px`), «Уведомления» (входящие лайки + история `match`/`ended` + запрос `requestWriteAccess`), экран **Wave Premium** (тарифы Stars и интерактивный обзор функций), «Настройки» (тема, палитры, фильтры, невидимка, скрытие профиля, сброс пропусков, ЧС, обновление `@username`, выход в браузере, удаление аккаунта), PWA-шторка установки, «Пригласить друзей», «О нас», «Правила» |
| `css/base.css`, `css/landing.css`, `css/network.css`, `css/auth.css` | CSS-токены 8 палитр (dark/light), единые safe-area, адаптив под браузер и ПК (`>= 768px`, `>= 960px`), плавные переходы экранов и модалок |
| `seasonal/newyear.css`, `seasonal/newyear.js` | Изолированное новогоднее оформление (`window.WAVE_NEW_YEAR`): DOM/CSS-снегопад `#nySnow`, SVG-гирлянда, переключение логотипа на `images/logo-ny.png` (`data-season="newyear"`), переключатель в Настройках для пользователей и `?ny=0/1` при включённом `wave_debug` у `DEV_ADMIN_ID` |
| `images/*`, `icons/*` | Два фирменных логотипа (`logo.png`, `logo-ny.png`), фото для лендинга и иконки PWA/favicon |
| `manifest.webmanifest`, `sw.js` | PWA-манифест (`display: standalone`) и Service Worker (`CACHE_NAME = 'wave-shell-v9'`): cache-first для изображений/иконок, network-first для HTML/CSS/JS |
| `vite.config.ts`, `package.json` | Скрипты `dev` (`vite --host 0.0.0.0 --port 3000`), `build` (`vite build`), `lint` (`node --check js/*.js seasonal/newyear.js`) |

---

## 9. Важные правила и зафиксированные решения

1. **Кэш-бастинг (`?v=N` и `sw.js`):** Telegram WebView и браузеры агрессивно кэшируют статику — при правках CSS/JS увеличивайте `?v=N` в `index.html` (для JS версии задаются в одном месте — в тегах `<link rel="preload" as="script" data-wave-script>`), а при обновлении иконок/логотипов/shell-ресурсов поднимайте `CACHE_NAME` в `sw.js`.
2. **`last_seen_at` только в фоне:** используется только для сортировки в `discover()`; бейдж «в сети / был недавно» в карточках анкет намеренно не показывается.
3. **Полноэкранный режим:** на мобильных (`ios`, `android`, `android_x`) в Mini App вызывается `tg.requestFullscreen()` при старте; на десктопе fullscreen не запрашивается.
4. **Ограничения окружения:** не использовать `window.alert` / `window.open`; dev-сервер работает на порту `3000`; перед коммитом прогонять `npm run lint` и `npm run build`.
5. **SQL-миграции в репозитории (`supabase/sql/`):**
   - `supabase/sql/001_security_and_cleanup.sql` — RPC `unpass_profile`, отзыв `browser_sessions` при удалении аккаунта, очистка `browser_*` в `wave_cleanup()` и снятие дубля `wave-cleanup`, проверка владельца `profiles.photo_path`, антиспам в `report_user()` и закрытие прямых прав `EXECUTE` на внутренние/dev `SECURITY DEFINER` функции.
   - `supabase/sql/002_storage_avatars_rls.sql` — строгая `SELECT`-политика Storage `avatars` через `public._can_view_avatar(name)` (закрывает доступ к фото заблокировавших и скрытых пользователей).
   - `supabase/sql/003_scale_readiness.sql` — `fillfactor = 80` на `profiles` (HOT-updates для частых `touch_last_seen`), partial-индекс `idx_browser_auth_challenges_pending_created` и индекс `idx_reports_target_user`.
   - `supabase/sql/004_discover_postgis_scale.sql` — PostGIS в схеме `extensions`, колонка `profiles.geog` + триггер `profiles_z_geog_sync`, индексы `idx_profiles_city_discover` / `idx_profiles_geog_gist` / `idx_waves_to_from` и каскадный `discover()` по зонам 0 → 1 → 2 → 3 → 4 с раздельными Anti-Join.
   - `supabase/sql/005_instant_like_pushes.sql` — мгновенная отправка пушей о каждом лайке в `_push_notification()` и снятие cron-задачи `wave-like-digest`.
   - `supabase/sql/006_profile_pulse.sql` — таблица `profile_views` (TTL 14д в `wave_cleanup()`), пакетный RPC `track_profile_views(jsonb)` и аналитика `my_profile_pulse()` для блока «Пульс анкеты» в «Моём профиле».
   - `supabase/sql/007_premium.sql` — база под **Wave Premium**: `profiles.premium_until` + `profiles.is_incognito` + триггер `profiles_premium_guard`, таблица `premium_orders`, серверная `grant_premium()` + `dev_set_premium()`, 5 слотов вместо 3, приоритет `+12` в `discover()`, режим невидимки, поле `is_premium` и серверное закрытие `unpass_profile()` / `reset_my_passes()` для бесплатных аккаунтов.
   - `supabase/sql/008_streaks.sql` — личные серии **«На волне»**: поля серий/таймзоны/заморозок в `profiles` (защищены `profiles_premium_guard`), `sync_timezone()`, `_record_streak_activity()`, `my_streak()`, `restore_streak_paid()`, `dev_set_streak()`, 2 заморозки/мес в Premium и почасовой `pg_cron` `wave-streak-cron`.
   - `supabase/sql/009_streaks_lean.sql` — упрощение серий под чистый огонёк: удаляет колонки прогресса `streak_boost_until` и `streak_extra_slot_until`, убирает бонусы серий из `discover()` и `wave_max_slots()` (приоритет и 5 слотов принадлежат только Wave Premium), оставляя чистый счётчик, заморозки Premium и восстановление за 35 ★.
   - `supabase/sql/010_premium_pulse.sql` — серверное закрытие детальной «Статистики за неделю» (`my_profile_pulse()`) для бесплатных аккаунтов (отдаёт `locked: true` и только тизер числа просмотров).
   - `supabase/sql/011_boost_and_discover_ranking.sql` — буст анкеты для Wave Premium (1 раз/день на 30 мин, `activate_boost()`, поля `boost_until`/`boost_started_at`, защита от конфликтов с `is_hidden`/`is_incognito`) и исправление ранжирования `discover()` (эшелоны `rank_tier`, приоритет активных анкет по интересам, лимит возрастного штрафа `-5`).
