-- ============================================================================
-- Wave — Миграция 003: профилактика масштабирования БД (задел под рост онлайна)
--
-- 1. fillfactor = 80 на public.profiles — оставляет 20% места на страницах
--    для HOT-updates, чтобы частые обновления touch_last_seen() не раздували
--    таблицу и GIN-индекс idx_profiles_intents_gin.
-- 2. Partial-индекс на public.browser_auth_challenges для быстрого подсчёта
--    активных pending-кодов в Edge Function browser-auth (rate-limit).
-- 3. Индекс на public.reports (target_user) для быстрого подсчёта общего числа
--    жалоб на анкету в Edge Function report-notify.
--
-- Безопасна для повторного запуска (идемпотентна), не блокирует работу
-- приложения. Запускать в Supabase Dashboard -> SQL Editor целиком.
-- ============================================================================

-- 1. HOT-updates для частых обновлений last_seen_at в profiles
--    (на новые/обновляемые страницы действует сразу, старые уплотнятся штатным autovacuum)
ALTER TABLE public.profiles
    SET (fillfactor = 80);

-- 2. Partial-индекс для глобального rate-limit в browser-auth
--    (status = 'pending' AND created_at >= now() - interval '1 minute')
CREATE INDEX IF NOT EXISTS idx_browser_auth_challenges_pending_created
    ON public.browser_auth_challenges USING btree (created_at DESC)
    WHERE (status = 'pending');

-- 3. Индекс для подсчёта всех жалоб на целевую анкету в report-notify
CREATE INDEX IF NOT EXISTS idx_reports_target_user
    ON public.reports USING btree (target_user);
