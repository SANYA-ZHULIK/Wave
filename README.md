# Wave — Telegram Mini App (Документация проекта и БД)

Документ содержит полную карту архитектуры **Wave** (фронтенд + внешний backend на **Supabase**), чтобы можно было быстро продолжить разработку в новом чате без повторного переноса контекста.

---

## 1. Общая архитектура

- **Фронтенд:** Vanilla HTML / CSS / JS (без фреймворков), сборка и dev-сервер через Vite (`index.html`, `css/*`, `js/*`).
- **Бэкенд:** Внешний проект **Supabase** (`PostgreSQL` + `PostgREST` + `Storage` + `Realtime` + `Edge Functions` + `pg_cron` + `pg_net`).
  - **Project Ref:** `jutfmqseclffgyfchiqv`
  - **URL:** `https://jutfmqseclffgyfchiqv.supabase.co`
  - **Клиентский доступ:** прямой `fetch` из `js/supabase.js` (без тяжёлого SDK для REST/RPC/Storage); `@supabase/supabase-js@2.45.4` (UMD через CDN) используется **только** для Realtime-подписки на `notifications`.
  - **Anon key:** публичный (вшит в `js/supabase.js`), безопасность полностью обеспечивается **RLS** и кастомными **JWT** из Edge Function `telegram-auth`.

---

## 2. Авторизация (Telegram → Supabase JWT)

1. Внутри Telegram доступен `window.Telegram.WebApp.initData` (в обычном браузере он пустой — клиент работает в локальном/демо-режиме без запросов к защищённым таблицам).
2. `Supa.auth()` отправляет `initData` в Edge Function **`telegram-auth`**.
3. `telegram-auth` проверяет подпись Telegram (`HMAC-SHA256` с ключом `HMAC("WebAppData", BOT_TOKEN)`), проверяет свежесть `auth_date` (не старше 1 часа) и подписывает HS256 JWT секретом `WAVE_JWT_SECRET`:
   - `role: "authenticated"`, `aud: "authenticated"`, `sub: String(user.id)` (`tg_id`), срок жизни **1 час**.
4. `js/supabase.js` автоматически обновляет JWT за 2 минуты до истечения и пробрасывает свежий токен в Realtime (`client.realtime.setAuth(token)`).
5. В PostgreSQL текущий пользователь определяется по `sub` из JWT (в RLS и `SECURITY DEFINER` RPC).

---

## 3. Структура базы данных (PostgreSQL / Supabase)

### Таблицы

| Таблица | Назначение | Основные поля |
|---|---|---|
| **`profiles`** | Анкеты пользователей | `tg_id` (PK, bigint), `name`, `age` (18–99), `gender`, `looking`, `city`, `city_key`, `lat`, `lon`, `intents` (`text[]`, ≤ 5), `bio`, `photo_path`, `tg_username`, `is_hidden` (bool), `last_seen_at` (timestamptz), `created_at`, `updated_at`. Защищено RLS (только своя строка), `CHECK`-ограничениями и триггером `profiles_city_guard` (`_profile_city_guard()`) |
| **`cities`** | Публичный справочник городов (доступен по `anon`) | `key`, `name`, `region`, `population`, координаты `lat`/`lon` (на клиенте кэшируется в `localStorage` на 7 дней) |
| **`waves`** | Лайки и активные взаимные волны | `id`, `from_id`, `to_id`, `status` (`pending` / `matched` / `declined` / `ended`), `message`, `created_at`, `resolved_at`. При взаимной симпатии обе направленные строки (`A→B` и `B→A`) имеют статус `matched`; лимит **максимум 3 активных слота** защищён транзакционными advisory-блокировками `pg_advisory_xact_lock(least/greatest)` |
| **`passes`** | Пропущенные в ленте анкеты (TTL 2 дня) | `user_id`, `target_id`, `created_at` |
| **`notifications`** | Внутренние и push-уведомления (включён **Realtime**) | `id`, `user_id`, `kind` (`like` / `match` / `ended`), `data` (jsonb), `read_at` (в `my_notifications` отдаётся булево `is_read`), `pushed_at` (timestamptz — отметка отправки Telegram push), `created_at` |
| **`blocks`** | Чёрный список пользователей | `user_id`, `target_id`, `created_at` |
| **`reports`** | Жалобы на анкеты | `from_user`, `target_user`, `reason`, `details`, `created_at` |

### Индексы и оптимизация БД
- Настроен набор из 15+ индексов (в т.ч. по `profiles(city_key)`, `profiles(lat, lon)`, `profiles(last_seen_at)`, `waves`, `passes`, `blocks`, `notifications(user_id, created_at)` и частичные индексы для неотправленных пушей `pushed_at IS NULL`).
- В `profiles` поддерживаются `city_key`, `lat`, `lon` для быстрого гео-ранжирования в `discover()` без тяжёлых join/lower на лету.

---

## 4. SQL RPC-функции (используются клиентом)

Все основные бизнес-операции выполняются через `POST /rest/v1/rpc/<fn>` (`Supa.rpc(...)`):

### Лента и активность
- **`discover(p_intent, p_same_city, p_limit, p_offset, p_age_min, p_age_max, p_only_with_bio)`**
  - Подбирает анкеты с учётом взаимного пола/предпочтений (`gender`/`looking`), фильтров (интерес, город, возраст, только с описанием), исключает скрытые анкеты (`is_hidden`), `passes`, уже существующие `waves` и `blocks` (в обе стороны).
  - Сортирует по близости (свой город → ближайшие города по `lat`/`lon`) и свежести активности `last_seen_at`.
  - *Важно:* `tg_username` в ленте **не возвращается** (раскрывается только в `my_matches`).
- **`touch_last_seen()`**
  - Обновляет `profiles.last_seen_at = now()` для текущего пользователя. Вызывается клиентом не чаще 1 раза в 5 минут и при сохранении профиля.
- **`pass_profile(p_target)`** — добавляет анкету в `passes`.
- **`reset_my_passes()`** — очищает все пропуски текущего пользователя (в `js/supabase.js` есть fallback на `DELETE /rest/v1/passes?user_id=eq.{tg_id}`).

### Волны, слоты и мэтчи
- **`wave_status()`** — возвращает состояние слотов (`used`, `max` = 3), счётчики входящих лайков и непрочитанных уведомлений.
- **`send_wave(p_to, p_message)`** — отправляет лайк/волну с опциональным первым сообщением. Если у адресата уже есть встречный `pending`-лайк и у обоих свободны слоты — сразу создаёт мэтч и уведомления `match`.
- **`respond_wave(p_wave_id, p_accept)`** — принять (`true`, создаёт мэтч если свободен слот) или отклонить (`false`) входящий лайк.
- **`end_wave(p_other)`** — завершает активную волну, освобождает слоты у обоих, создаёт уведомление `ended` второму участнику.
- **`my_matches()`** — возвращает список активных взаимных волн **вместе с `tg_username`** для перехода в Telegram.
- **`my_incoming()`** — возвращает входящие `pending`-лайки.

### Уведомления
- **`my_notifications(p_limit)`** — последние уведомления пользователя (в разделе «Уведомления» `p_limit: 30`, при проверке офлайн-мэтча `p_limit: 12`).
- **`mark_notifications_read(p_ids)`** — отмечает массив `id` уведомлений прочитанными.
- **`clear_notifications()`** — очищает список уведомлений пользователя.

### Безопасность и аккаунт
- **`block_user(p_target)`**, **`unblock_user(p_target)`**, **`my_blocked_users()`** — управление чёрным списком.
- **`report_user(p_target, p_reason, p_details)`** — отправка жалобы.
- **`delete_my_account()`** — каскадное удаление профиля и связанных данных (после успешного RPC клиент удаляет текущий файл аватара и legacy `{tg_id}/avatar.jpg` из Storage).

### Прямые REST-запросы к таблицам (через RLS)
- `GET /rest/v1/profiles?tg_id=eq.{tg_id}` — загрузка своего профиля (`Supa.loadProfile()`).
- `POST /rest/v1/profiles?on_conflict=tg_id` (`Prefer: resolution=merge-duplicates`) — создание/обновление профиля (`Supa.saveProfile()`).
- `PATCH /rest/v1/profiles?tg_id=eq.{tg_id}` — обновление `tg_username` (`setUsername`) и `is_hidden` (`setHidden`).
- `GET /rest/v1/cities?select=name,region,population&order=population.desc.nullslast&limit=2000` — загрузка справочника городов (`anon`).

---

## 5. Триггеры и фоновые задачи (`pg_cron` и `Vault`)

- Секреты для вызовов `pg_net` из БД хранятся в **`vault.decrypted_secrets`**: `wave_notify_url` и `wave_notify_secret` (соответствует `NOTIFY_SECRET` в Edge Functions).

### Триггер `_push_notification()` (`trg_push_notification`, `AFTER INSERT ON notifications`)
- Для `kind IN ('match', 'ended')`: мгновенно вызывает Edge Function `notify` через `pg_net` и проставляет `pushed_at = now()`.
- Для `kind = 'like'`: **не отправляет** push мгновенно — оставляет `pushed_at IS NULL`, чтобы сгруппировать несколько лайков в один дайджест и показать пользователю реальное количество лайков без спама.
- Старый триггер `cleanup_old_notifications` (на каждый `INSERT`) **удалён** — очистка вынесена в `pg_cron`.

### Триггер `_push_report_to_admin()` (`trg_reports_notify_admin`, `AFTER INSERT ON reports`)
- Берёт `wave_notify_secret` из `vault.decrypted_secrets` и через `pg_net` (`net.http_post`) мгновенно вызывает Edge Function `report-notify` с заголовком `x-notify-secret`, передавая `from_user`, `target_user`, `reason`, `details`.
- Ошибка HTTP-вызова перехватывается, чтобы не блокировать сохранение самой жалобы в БД.

### Задачи `pg_cron` (активные в БД)

| `jobname` | Расписание | Функция | Назначение |
|---|---|---|---|
| **`wave-hourly-cleanup`** | `15 * * * *` (раз в час) | `wave_cleanup()` | Удаляет старые прочитанные уведомления и устаревшие служебные записи |
| **`wave-like-digest`** | `*/5 * * * *` (каждые 5 мин) | `flush_like_pushes()` | Собирает пользователей с неотправленными лайками (`kind = 'like'`, `pushed_at IS NULL`, соблюдая антиспам-окно), помечает их `pushed_at = now()` и шлёт **1 сводный push** в `notify` с количеством новых лайков (`new_count`) и общим числом ожидающих ответа (`total_pending`) |

---

## 6. Supabase Edge Functions (Deno)

### `telegram-auth`
- **Verify JWT:** отключён (принимает `initData` и сам выдаёт JWT).
- **Секреты:** `BOT_TOKEN`, `WAVE_JWT_SECRET` (Legacy JWT Secret проекта Supabase).
- **Эндпоинты:** `GET` → `{ ok: true, service: "telegram-auth" }`; `POST { initData }` → `{ token, tg_id }`.

### `notify`
- **Verify JWT:** **отключён**; защита через заголовок `x-notify-secret`, сверяемый с секретом `NOTIFY_SECRET`.
- **Секреты:** `BOT_TOKEN`, `NOTIFY_SECRET`, `APP_URL` (HTTPS-адрес Mini App для inline-кнопки «Открыть Wave»).
- **Поведение:**
  - Игнорирует фейковые/тестовые `user_id < 0`.
  - Отправляет сообщение через Telegram Bot API (`sendMessage`) с inline-кнопкой `Открыть Wave` (`web_app: { url: APP_URL }`).
  - Поддерживает виды уведомлений:
    - `like` — поддерживает одиночный лайк и сводный дайджест (`new_count`, `total_pending`, корректные русские склонения, ссылка на раздел **«Уведомления»**).
    - `match` — сообщение о взаимной волне с именем собеседника.
    - `ended` — сообщение о завершении волны и освобождении слота.
  - Ответ `403` от Telegram (бот заблокирован пользователем) обрабатывается штатно как `200`.

### `telegram-webhook` (`supabase/functions/telegram-webhook/index.ts`)
- **Verify JWT:** **отключён** (`--no-verify-jwt`); подлинность запросов проверяется через заголовок `x-telegram-bot-api-secret-token`, сверяемый с секретом `TG_WEBHOOK_SECRET`.
- **Секреты:** `BOT_TOKEN`, `APP_URL`, `TG_WEBHOOK_SECRET` (обязательные); `BOT_USERNAME` (`DatingWave_bot`), `SUPPORT_URL` (`https://t.me/zhul1nsky`) — опциональные.
- **Команды:** `/start` (в т.ч. `?start=ref_...` / `invite`), `/open`, `/invite`, `/rules`, `/help`. Отвечает только в личных чатах и прикладывает inline-кнопку `Открыть Wave` (`web_app`).

### `report-notify` (`supabase/functions/report-notify/index.ts`)
- **Verify JWT:** **отключён** (`--no-verify-jwt`); основной вызов идёт из триггера БД с заголовком `x-notify-secret` (`NOTIFY_SECRET`), также поддерживается вызов по Wave JWT (`WAVE_JWT_SECRET`) с проверкой CORS (`APP_URL`, `ALLOWED_ORIGINS`).
- **Секреты:** `BOT_TOKEN`, `NOTIFY_SECRET`, `ADMIN_TG_ID` (числовой ID админа или список через запятую), `APP_URL`, `WAVE_JWT_SECRET`, опционально `ALLOWED_ORIGINS` (`SUPABASE_URL` и `SUPABASE_SERVICE_ROLE_KEY` подставляются средой Supabase).
- **Поведение:** загружает анкеты `target_user` и `from_user`, считает общее количество жалоб на профиль, при наличии `photo_path` забирает фото из приватного bucket `avatars` и отправляет админу уведомление в Telegram (`sendPhoto` с фолбэком на `sendMessage` без `tg://`-ссылок).

---

## 7. Supabase Storage

- **Bucket:** `avatars` (**приватный**).
- **Путь файла:** `{tg_id}/{uuid}.jpg` (случайное имя закрывает перебор по `tg_id` и кэширование старого фото; старый файл удаляется после успешного `saveProfile`, политика Storage проверяет папку `(storage.foldername(name))[1] = sub`). `Content-Type: image/jpeg`, `Cache-Control: 3600`.
- **Доступ к фото:** только через временные подписанные ссылки (**Signed URLs**, срок 1 час):
  - `Supa.signedUrl(path)` — одиночная ссылка.
  - `Supa.signedUrls(paths)` — пакетный запрос (`POST /storage/v1/object/sign/avatars`) за 1 HTTP-вызов с fallback на одиночные.
  - Клиентский кэш `signedUrlCache` в `js/supabase.js` хранит ссылки с учётом TTL (`expiresIn - 300s`).
- **Сжатие на клиенте (`js/landing.js`):** макс. ширина `820px`, целевой размер `<= 170 KB`, минимальное качество JPEG `0.68`.

---

## 8. Структура фронтенда и ключевые механизмы

| Файл | Ответственность |
|---|---|
| `index.html` | Разметка всех экранов (сплэш, лендинг, регистрация, профиль, лента, волны, уведомления, «О нас», правила, меню, настройки, модалки, просмотр фото, мэтч-оверлей) и подключение ассетов с `?v=N` |
| `js/telegram.js` | Мост с Telegram WebApp API (`ready()`, `expand()`, `requestFullscreen()`, цвета `#0C061B`, `disableVerticalSwipes()`, `--safe-top`/`--safe-bottom`, хаптик, `BackButton`) |
| `js/supabase.js` | Клиент Supabase (JWT, REST, RPC, Storage, `signedUrlCache`, `touchLastSeen`, Realtime подписка/отписка) |
| `js/landing.js` | Онбординг/регистрация, загрузка и 7-дневный кэш городов, обработка и сжатие фото, экран профиля, переключение экранов `show()` с защитой от просвечивания лендинга (`body.has-screen`) |
| `js/feed.js` | Лента анкет, свайпы, фильтры, мультиинтересный подбор вопросов (`promptsFor`), предзагрузка фото (до 2 следующих карточек), очередь тостов, экран «Волны», мэтч-оверлей, пауза Realtime и адаптивный поллинг, обучение, отправка жалоб с сокрытием анкеты |
| `js/nav.js` | Боковое меню, навигация между экранами, «Уведомления», «Настройки», «О нас», «Правила», управление ЧС и удалением аккаунта |
| `css/base.css`, `css/landing.css`, `css/network.css`, `css/auth.css` | Стили всех экранов, единые safe-area переменные и плавные переходы экранов |
| `seasonal/newyear.css`, `seasonal/newyear.js` | Изолированное сезонное оформление: флаг `window.WAVE_NEW_YEAR`, снегопад `#nySnow`, гирлянда, колпак на сплэше, поддержка `?ny=0/1` и debug-переключателя в Настройках |

---

## 9. Важные правила и зафиксированные продуктовые решения

1. **Кэш-бастинг (`?v=N`):** Telegram WebView агрессивно кэширует статику — после любого изменения CSS/JS обязательно увеличивать версию `?v=N` в `index.html`.
2. **Сортировка по активности (`last_seen_at`):** работает **только в фоне** в `discover()`; видимый бейдж «в сети / был недавно» на карточках анкет намеренно **не показывается**.
3. **Полноэкранный режим:** на мобильных (`ios`, `android`, `android_x`) вызывается `tg.requestFullscreen()` один раз при старте (чтобы inline-кнопка «Открыть Wave» и кнопка меню «Open» тоже открывались на весь экран). На десктопе fullscreen не запрашивается, а после ручного сворачивания кнопкой `⌄` приложение не разворачивается принудительно.
4. **Уведомления:** лайки не спамят по одному — группируются в дайджест через `pg_cron` (`wave-like-digest`), в тексте указывается раздел **«Уведомления»**. Уведомления о жалобах админу идут через триггер на `reports` и `report-notify`.
5. **Сезонное оформление:** полностью вынесено в папку `seasonal/` (`seasonal/newyear.css` + `seasonal/newyear.js`); управляется флагом `window.WAVE_NEW_YEAR` (или `?ny=0/1` и debug-переключателем в Настройках) и ограничено снегопадом, гирляндой и шапкой на сплэше.
6. **Ограничения окружения:** не использовать `window.alert` / `window.open`; dev-сервер работает на порту `3000`; синтаксис JS проверяется через `npm run lint` (`node --check js/*.js seasonal/newyear.js`).
