-- ============================================================================
-- Wave — Миграция 001: исправление Undo пропуска, отзыв браузерных сессий,
-- очистка browser_*, защита profiles/reports и ограничение прав RPC.
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor целиком.
-- ============================================================================

-- 1. Серверный откат пропуска (Undo) для таблицы passes
CREATE OR REPLACE FUNCTION public.unpass_profile(p_target bigint)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    n int;
begin
    if me is null or p_target is null then
        return false;
    end if;

    delete from public.passes
     where user_id = me
       and target_id = p_target;
    get diagnostics n = row_count;
    return n > 0;
end;
$function$;


-- 2. Удаление аккаунта: также отзываем все браузерные сессии и активные коды входа
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
begin
    if me is null then
        return;
    end if;

    delete from public.browser_sessions where tg_id = me;
    delete from public.browser_auth_challenges where tg_id = me;
    delete from public.notifications where user_id = me;
    delete from public.passes where user_id = me or target_id = me;
    delete from public.blocks where user_id = me or target_id = me;
    delete from public.waves where from_id = me or to_id = me;
    delete from public.profiles where tg_id = me;
end;
$function$;


-- 3. Плановая очистка: добавляем просроченные browser_auth_challenges и browser_sessions
--    и убираем дублирующую cron-задачу 'wave-cleanup' (остаётся почасовая 'wave-hourly-cleanup')
CREATE OR REPLACE FUNCTION public.wave_cleanup()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    p int;
    n int;
    c int;
    s int;
begin
    delete from public.passes
     where created_at < now() - public.wave_pass_ttl();
    get diagnostics p = row_count;

    delete from public.notifications
     where (kind = 'like'
            and created_at < now() - interval '2 hours'
            and (pushed_at is not null or read_at is not null or created_at < now() - interval '6 hours'))
        or (kind <> 'like' and created_at < now() - interval '7 days');
    get diagnostics n = row_count;

    delete from public.browser_auth_challenges
     where expires_at < now();
    get diagnostics c = row_count;

    delete from public.browser_sessions
     where expires_at < now();
    get diagnostics s = row_count;

    return jsonb_build_object(
        'passes_deleted', p,
        'notifications_deleted', n,
        'challenges_deleted', c,
        'sessions_deleted', s
    );
end;
$function$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
        IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'wave-cleanup')
           AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'wave-hourly-cleanup') THEN
            PERFORM cron.unschedule('wave-cleanup');
        END IF;
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Не удалось снять дублирующую cron-задачу wave-cleanup: %', SQLERRM;
END $$;


-- 4. Защита profiles.photo_path (владелец папки {tg_id}/...) и индекс для проверки Storage
CREATE INDEX IF NOT EXISTS idx_profiles_photo_path
    ON public.profiles USING btree (photo_path)
    WHERE (photo_path IS NOT NULL);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint
         WHERE conrelid = 'public.profiles'::regclass
           AND conname = 'profiles_photo_path_owner'
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_photo_path_owner
            CHECK (
                photo_path IS NULL
                OR (
                    photo_path ~ ('^' || tg_id::text || '/[A-Za-z0-9_.-]+$')
                    AND photo_path NOT LIKE '%..%'
                )
            ) NOT VALID;
    END IF;
END $$;

DO $$
BEGIN
    ALTER TABLE public.profiles VALIDATE CONSTRAINT profiles_photo_path_owner;
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'profiles_photo_path_owner оставлен NOT VALID из-за старых строк (для всех новых записей уже действует).';
END $$;

DO $$
BEGIN
    ALTER TABLE public.profiles VALIDATE CONSTRAINT profiles_photo_required;
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'profiles_photo_required оставлен NOT VALID из-за старых строк (для всех новых записей уже действует).';
END $$;


-- 5. Защита таблицы reports от спама:
--    убираем прямой INSERT по RLS, добавляем индексы, дедупликацию (24ч) и rate-limit (5 жалоб/час) в report_user()
DROP POLICY IF EXISTS "reports_insert_own" ON public.reports;

CREATE INDEX IF NOT EXISTS idx_reports_from_target_created
    ON public.reports USING btree (from_user, target_user, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_from_created
    ON public.reports USING btree (from_user, created_at DESC);

CREATE OR REPLACE FUNCTION public.report_user(
    p_target bigint,
    p_reason text DEFAULT 'other'::text,
    p_details text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_reason text := lower(coalesce(nullif(btrim(p_reason), ''), 'other'));
    v_details text := nullif(left(btrim(coalesce(p_details, '')), 400), '');
    recent_cnt int;
begin
    if me is null or p_target is null or me = p_target then
        return;
    end if;

    if not exists (select 1 from public.profiles where tg_id = p_target) then
        return;
    end if;

    if v_reason not in ('fake', 'spam', 'inappropriate', 'scam', 'other') then
        v_reason := 'other';
    end if;

    -- Сериализуем параллельные жалобы одного пользователя
    perform pg_advisory_xact_lock(hashtext('report:' || me::text));

    -- Не дублируем жалобу на одну и ту же анкету чаще раза в 24 часа
    if exists (
        select 1
          from public.reports r
         where r.from_user = me
           and r.target_user = p_target
           and r.created_at > now() - interval '24 hours'
    ) then
        return;
    end if;

    -- Защита от спама: не более 5 жалоб в час с одного аккаунта
    select count(*)::int
      into recent_cnt
      from public.reports r
     where r.from_user = me
       and r.created_at > now() - interval '1 hour';

    if recent_cnt >= 5 then
        return;
    end if;

    insert into public.reports (from_user, target_user, reason, details)
    values (me, p_target, v_reason, v_details);
end;
$function$;


-- 6. Закрываем прямой вызов внутренних и dev SECURITY DEFINER функций для anon/authenticated
REVOKE ALL ON FUNCTION public._notify(bigint, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wave_cleanup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.flush_like_pushes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleanup_old_notifications() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.dev_fake_waves(bigint, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.dev_fake_accept(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.dev_reset(bigint) FROM PUBLIC, anon, authenticated;

-- Закрываем клиентские RPC от роли anon (оставляем только authenticated)
REVOKE EXECUTE ON FUNCTION public.block_user(bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clear_notifications() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.consume_notifications(bigint[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.end_wave(bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mark_notifications_read(bigint[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_blocked_users() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_incoming() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_matches() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_notifications(integer, bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.pass_profile(bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.unpass_profile(bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.report_user(bigint, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reset_my_passes() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.respond_wave(bigint, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.send_wave(bigint, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.touch_last_seen() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.unblock_user(bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.wave_status() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.block_user(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clear_notifications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.consume_notifications(bigint[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_wave(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read(bigint[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_blocked_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_incoming() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_matches() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_notifications(integer, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pass_profile(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unpass_profile(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_user(bigint, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_my_passes() TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_wave(bigint, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_wave(bigint, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.touch_last_seen() TO authenticated;
GRANT EXECUTE ON FUNCTION public.unblock_user(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wave_status() TO authenticated;
