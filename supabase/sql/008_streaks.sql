-- ============================================================================
-- Wave — Миграция 008: Серии «На волне» (стрики, заморозки, награды, пуши)
--
-- Что добавляет:
--   1. Колонки серии в `public.profiles`:
--      `streak_count`, `streak_best`, `last_streak_date`, `daily_actions_date`,
--      `daily_swipes_count`, `timezone`, `timezone_updated_at`, `freezes_left`,
--      `freezes_refreshed_at`, `lost_streak_count`, `streak_lost_at`,
--      `streak_boost_until`, `streak_extra_slot_until`, `streak_push_date`.
--      Все колонки защищены триггером `profiles_premium_guard` от подмены клиентом.
--   2. Безопасную работу с таймзонами (`_safe_tz`, `_local_today`, `sync_timezone`),
--      защиту от перевода часов (смена не чаще раза в 24ч, смещение <= +14ч).
--   3. Движок начисления `_record_streak_activity(uid, actions, instant)`:
--      порог = 3 просмотра/свайпа в ленте ИЛИ 1 лайк/ответ на волну.
--      Награды:
--        • 3 дня  — лёгкий приоритет (+4 в discover пока серия активна >= 3д)
--        • 7 дней — мини-буст (+10 в discover) на 24 часа + пуш
--        • 14 дней — +1 временный слот волн на 3 дня + пуш
--        • 30 дней (и каждые 30д) — +1 бесплатная заморозка серии
--      Заморозки: Free = 0 на старте (+1 за 30д), Premium = 2 заморозки в месяц.
--   4. Интеграцию в `wave_max_slots(uid)`, `wave_status()`, `discover()`,
--      `pass_profile()`, `track_profile_views()`, `send_wave()`, `respond_wave()`,
--      `grant_premium()`, `dev_set_premium()`.
--   5. Клиентский RPC `my_streak()`, серверный `restore_streak_paid()` (под 35 ★),
--      dev-утилиту `dev_set_streak()` и почасовой cron `wave-streak-cron`.
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor в чистой вкладке целиком.
-- ============================================================================

-- 1. Колонки серий в public.profiles
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS streak_count            integer     NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS streak_best             integer     NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_streak_date        date,
    ADD COLUMN IF NOT EXISTS daily_actions_date      date,
    ADD COLUMN IF NOT EXISTS daily_swipes_count      integer     NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS timezone                varchar(64) NOT NULL DEFAULT 'Europe/Moscow',
    ADD COLUMN IF NOT EXISTS timezone_updated_at     timestamptz,
    ADD COLUMN IF NOT EXISTS freezes_left            integer     NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS freezes_refreshed_at    timestamptz,
    ADD COLUMN IF NOT EXISTS lost_streak_count       integer     NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS streak_lost_at          timestamptz,
    ADD COLUMN IF NOT EXISTS streak_boost_until      timestamptz,
    ADD COLUMN IF NOT EXISTS streak_extra_slot_until timestamptz,
    ADD COLUMN IF NOT EXISTS streak_push_date        date;

CREATE INDEX IF NOT EXISTS idx_profiles_streak_cron
    ON public.profiles USING btree (timezone, last_streak_date)
    WHERE (streak_count >= 2 AND NOT is_hidden);

-- Инициализируем 2 заморозки всем уже активным Premium-пользователям (однократно)
UPDATE public.profiles
   SET freezes_left = greatest(freezes_left, 2),
       freezes_refreshed_at = now()
 WHERE premium_until IS NOT NULL
   AND premium_until > now()
   AND freezes_refreshed_at IS NULL;


-- 2. Расширяем защитный триггер profiles_premium_guard:
--    клиент не может напрямую менять premium_until, is_incognito или поля серии/заморозок
CREATE OR REPLACE FUNCTION public._profile_premium_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_is_client boolean := coalesce(auth.role(), '') IN ('anon', 'authenticated')
                           AND current_setting('wave.allow_premium_write', true) IS DISTINCT FROM '1';
begin
    if v_is_client then
        if TG_OP = 'INSERT' then
            NEW.premium_until := NULL;
            NEW.is_incognito := false;
            NEW.streak_count := 0;
            NEW.streak_best := 0;
            NEW.last_streak_date := NULL;
            NEW.daily_actions_date := NULL;
            NEW.daily_swipes_count := 0;
            NEW.timezone := 'Europe/Moscow';
            NEW.timezone_updated_at := NULL;
            NEW.freezes_left := 0;
            NEW.freezes_refreshed_at := NULL;
            NEW.lost_streak_count := 0;
            NEW.streak_lost_at := NULL;
            NEW.streak_boost_until := NULL;
            NEW.streak_extra_slot_until := NULL;
            NEW.streak_push_date := NULL;
        else
            NEW.premium_until := OLD.premium_until;
            NEW.streak_count := OLD.streak_count;
            NEW.streak_best := OLD.streak_best;
            NEW.last_streak_date := OLD.last_streak_date;
            NEW.daily_actions_date := OLD.daily_actions_date;
            NEW.daily_swipes_count := OLD.daily_swipes_count;
            NEW.timezone := OLD.timezone;
            NEW.timezone_updated_at := OLD.timezone_updated_at;
            NEW.freezes_left := OLD.freezes_left;
            NEW.freezes_refreshed_at := OLD.freezes_refreshed_at;
            NEW.lost_streak_count := OLD.lost_streak_count;
            NEW.streak_lost_at := OLD.streak_lost_at;
            NEW.streak_boost_until := OLD.streak_boost_until;
            NEW.streak_extra_slot_until := OLD.streak_extra_slot_until;
            NEW.streak_push_date := OLD.streak_push_date;
        end if;
    end if;

    if NEW.is_incognito and (NEW.premium_until is null or NEW.premium_until <= now()) then
        NEW.is_incognito := false;
    end if;

    return NEW;
end;
$function$;

REVOKE ALL ON FUNCTION public._profile_premium_guard() FROM PUBLIC, anon, authenticated;


-- 3. Хелперы таймзоны и пушей серии
CREATE OR REPLACE FUNCTION public._safe_tz(p_tz text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $function$
    select coalesce(
        (select name
           from pg_catalog.pg_timezone_names
          where name = nullif(btrim(coalesce(p_tz, '')), '')
            and utc_offset >= interval '-12 hours'
            and utc_offset <= interval '14 hours'
          limit 1),
        'Europe/Moscow'
    );
$function$;

REVOKE ALL ON FUNCTION public._safe_tz(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._local_today(p_tz text)
RETURNS date
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    select (now() AT TIME ZONE public._safe_tz(p_tz))::date;
$function$;

REVOKE ALL ON FUNCTION public._local_today(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._send_streak_push(p_user bigint, p_kind text, p_data jsonb DEFAULT '{}'::jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
    v_url text;
    v_secret text;
begin
    if p_user is null or p_user <= 0 then
        return;
    end if;

    select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'wave_notify_url';
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'wave_notify_secret';
    if v_url is null or v_secret is null then
        return;
    end if;

    begin
        perform net.http_post(
            url := v_url,
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', v_secret),
            body := jsonb_build_object('user_id', p_user, 'kind', p_kind, 'data', coalesce(p_data, '{}'::jsonb))
        );
    exception when others then null;
    end;
end;
$function$;

REVOKE ALL ON FUNCTION public._send_streak_push(bigint, text, jsonb) FROM PUBLIC, anon, authenticated;


-- 4. Синхронизация таймзоны пользователя (не чаще раза в 24 часа + проверка смещения <= +14ч)
CREATE OR REPLACE FUNCTION public.sync_timezone(p_tz text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_valid_tz text;
    v_cur_tz text;
    v_updated timestamptz;
    v_new_local timestamp;
begin
    if me is null then
        return 'Europe/Moscow';
    end if;

    v_valid_tz := public._safe_tz(p_tz);

    select p.timezone, p.timezone_updated_at
      into v_cur_tz, v_updated
      from public.profiles p
     where p.tg_id = me;

    if not found then
        return v_valid_tz;
    end if;

    if v_cur_tz = v_valid_tz then
        if v_updated is null then
            perform set_config('wave.allow_premium_write', '1', true);
            update public.profiles set timezone_updated_at = now() where tg_id = me;
        end if;
        return v_cur_tz;
    end if;

    -- Антифрод: менять таймзону можно не чаще раза в 24 часа
    if v_updated is not null and v_updated > now() - interval '24 hours' then
        return v_cur_tz;
    end if;

    -- Дополнительная проверка: локальная дата не опережает UTC больше чем на +14 часов
    v_new_local := (now() AT TIME ZONE v_valid_tz);
    if v_new_local > (now() AT TIME ZONE 'utc') + interval '14 hours' then
        return v_cur_tz;
    end if;

    perform set_config('wave.allow_premium_write', '1', true);
    update public.profiles
       set timezone = v_valid_tz,
           timezone_updated_at = now()
     where tg_id = me;

    return v_valid_tz;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.sync_timezone(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_timezone(text) TO authenticated;


-- 5. Основной движок начисления серии «На волне»
CREATE OR REPLACE FUNCTION public._record_streak_activity(
    p_user bigint,
    p_actions integer DEFAULT 1,
    p_instant boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    p public.profiles%rowtype;
    v_now timestamptz := now();
    v_today date;
    v_diff integer;
    v_daily integer;
    v_streak integer;
    v_best integer;
    v_freezes integer;
    v_lost integer;
    v_lost_at timestamptz;
    v_boost_until timestamptz;
    v_slot_until timestamptz;
    v_frozen_used boolean := false;
    v_milestone text := null;
    v_is_prem boolean := false;
    v_goal constant integer := 3;
begin
    if p_user is null or p_user <= 0 then
        return jsonb_build_object('credited', false);
    end if;

    select * into p
      from public.profiles
     where tg_id = p_user
     for update;

    if not found then
        return jsonb_build_object('credited', false);
    end if;

    v_today := public._local_today(p.timezone);
    v_is_prem := (p.premium_until is not null and p.premium_until > v_now);
    v_freezes := coalesce(p.freezes_left, 0);

    -- Авто-пополнение 2 заморозок раз в 30 дней для активного Premium
    if v_is_prem and (p.freezes_refreshed_at is null or p.freezes_refreshed_at < v_now - interval '30 days') then
        v_freezes := greatest(v_freezes, 2);
        p.freezes_refreshed_at := v_now;
    end if;

    -- Очищаем истёкшее 24-часовое окно восстановления
    v_lost := coalesce(p.lost_streak_count, 0);
    v_lost_at := p.streak_lost_at;
    if v_lost_at is not null and v_lost_at < v_now - interval '24 hours' then
        v_lost := 0;
        v_lost_at := NULL;
    end if;

    -- Счётчик действий за текущие локальные сутки
    if p.daily_actions_date is distinct from v_today then
        v_daily := greatest(0, coalesce(p_actions, 1));
    else
        v_daily := least(1000, coalesce(p.daily_swipes_count, 0) + greatest(0, coalesce(p_actions, 1)));
    end if;

    v_streak := coalesce(p.streak_count, 0);
    v_best := coalesce(p.streak_best, 0);
    v_boost_until := p.streak_boost_until;
    v_slot_until := p.streak_extra_slot_until;

    -- Уже засчитано сегодня — просто обновляем счётчик действий
    if p.last_streak_date = v_today then
        perform set_config('wave.allow_premium_write', '1', true);
        update public.profiles
           set daily_actions_date = v_today,
               daily_swipes_count = v_daily,
               freezes_left = v_freezes,
               freezes_refreshed_at = p.freezes_refreshed_at,
               lost_streak_count = v_lost,
               streak_lost_at = v_lost_at
         where tg_id = p_user;

        return jsonb_build_object(
            'credited', false,
            'done_today', true,
            'streak_count', v_streak,
            'daily_actions', v_daily,
            'daily_goal', v_goal
        );
    end if;

    -- Порог засчёта не достигнут (нужно 3 действия в ленте ИЛИ 1 лайк/ответ)
    if not coalesce(p_instant, false) and v_daily < v_goal then
        perform set_config('wave.allow_premium_write', '1', true);
        update public.profiles
           set daily_actions_date = v_today,
               daily_swipes_count = v_daily,
               freezes_left = v_freezes,
               freezes_refreshed_at = p.freezes_refreshed_at,
               lost_streak_count = v_lost,
               streak_lost_at = v_lost_at
         where tg_id = p_user;

        return jsonb_build_object(
            'credited', false,
            'done_today', false,
            'streak_count', v_streak,
            'daily_actions', v_daily,
            'daily_goal', v_goal
        );
    end if;

    -- День засчитан! Пересчитываем серию по разнице локальных дат
    if p.last_streak_date is null then
        v_streak := 1;
    else
        v_diff := v_today - p.last_streak_date;
        if v_diff <= 0 then
            -- На случай обратной смены таймзоны: день уже был закрыт
            v_streak := greatest(1, v_streak);
        elsif v_diff = 1 then
            v_streak := greatest(0, v_streak) + 1;
            v_lost := 0;
            v_lost_at := NULL;
        elsif v_diff = 2 then
            if v_freezes > 0 and v_streak > 0 then
                -- Авто-заморозка спасает серию при пропуске 1 дня
                v_freezes := v_freezes - 1;
                v_streak := v_streak + 1;
                v_frozen_used := true;
                v_lost := 0;
                v_lost_at := NULL;
            else
                if v_streak >= 3 and v_lost_at is null then
                    v_lost := v_streak;
                    v_lost_at := v_now;
                end if;
                v_streak := 1;
            end if;
        else
            -- Пропущено >= 2 дней подряд
            if v_streak >= 3 and v_lost_at is null then
                v_lost := v_streak;
                v_lost_at := v_now;
            end if;
            v_streak := 1;
        end if;
    end if;

    v_best := greatest(v_best, v_streak);

    -- Проверяем рубежи наград (3 / 7 / 14 / 30 дней)
    if v_streak = 3 then
        v_milestone := '3d';
    elsif v_streak = 7 then
        v_boost_until := greatest(coalesce(v_boost_until, v_now), v_now) + interval '24 hours';
        v_milestone := '7d';
    elsif v_streak = 14 then
        v_slot_until := greatest(coalesce(v_slot_until, v_now), v_now) + interval '3 days';
        v_milestone := '14d';
    elsif v_streak >= 30 and (v_streak % 30 = 0) then
        v_freezes := least(v_freezes + 1, 5);
        v_milestone := '30d';
    end if;

    perform set_config('wave.allow_premium_write', '1', true);
    update public.profiles
       set streak_count = v_streak,
           streak_best = v_best,
           last_streak_date = v_today,
           daily_actions_date = v_today,
           daily_swipes_count = greatest(v_daily, v_goal),
           freezes_left = v_freezes,
           freezes_refreshed_at = p.freezes_refreshed_at,
           lost_streak_count = v_lost,
           streak_lost_at = v_lost_at,
           streak_boost_until = v_boost_until,
           streak_extra_slot_until = v_slot_until
     where tg_id = p_user;

    -- Мгновенные пуши о ключевых наградах (7д и 14д)
    if v_milestone = '7d' then
        perform public._send_streak_push(p_user, 'streak_reward_7', jsonb_build_object('days', v_streak));
    elsif v_milestone = '14d' then
        perform public._send_streak_push(p_user, 'streak_reward_14', jsonb_build_object('days', v_streak));
    end if;

    return jsonb_build_object(
        'credited', true,
        'done_today', true,
        'streak_count', v_streak,
        'streak_best', v_best,
        'freezes_left', v_freezes,
        'frozen_used', v_frozen_used,
        'milestone', v_milestone,
        'boost_until', v_boost_until,
        'extra_slot_until', v_slot_until
    );
end;
$function$;

REVOKE ALL ON FUNCTION public._record_streak_activity(bigint, integer, boolean) FROM PUBLIC, anon, authenticated;


-- 6. Клиентский RPC my_streak(): возвращает актуальный статус серии для «Моего профиля»
CREATE OR REPLACE FUNCTION public.my_streak()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    p public.profiles%rowtype;
    v_now timestamptz := now();
    v_today date;
    v_diff integer;
    v_is_prem boolean := false;
    v_streak integer := 0;
    v_freezes integer := 0;
    v_lost integer := 0;
    v_lost_at timestamptz := NULL;
    v_daily integer := 0;
    v_done_today boolean := false;
    v_freeze_pending boolean := false;
    v_changed boolean := false;
begin
    if me is null then
        return null;
    end if;

    select * into p
      from public.profiles
     where tg_id = me;

    if not found then
        return null;
    end if;

    v_today := public._local_today(p.timezone);
    v_is_prem := (p.premium_until is not null and p.premium_until > v_now);
    v_freezes := coalesce(p.freezes_left, 0);
    v_streak := coalesce(p.streak_count, 0);
    v_lost := coalesce(p.lost_streak_count, 0);
    v_lost_at := p.streak_lost_at;

    -- Авто-пополнение заморозок Premium раз в 30 дней
    if v_is_prem and (p.freezes_refreshed_at is null or p.freezes_refreshed_at < v_now - interval '30 days') then
        v_freezes := greatest(v_freezes, 2);
        p.freezes_refreshed_at := v_now;
        v_changed := true;
    end if;

    -- Сброс протухшего окна восстановления
    if v_lost_at is not null and v_lost_at < v_now - interval '24 hours' then
        v_lost := 0;
        v_lost_at := NULL;
        v_changed := true;
    end if;

    if p.last_streak_date is not null then
        v_diff := v_today - p.last_streak_date;
        if v_diff = 0 then
            v_done_today := true;
        elsif v_diff = 2 and v_streak > 0 then
            if v_freezes > 0 then
                -- Заморозка готова спасти серию при первом действии сегодня
                v_freeze_pending := true;
            else
                if v_streak >= 3 and v_lost_at is null then
                    v_lost := v_streak;
                    v_lost_at := v_now;
                end if;
                v_streak := 0;
                v_changed := true;
            end if;
        elsif v_diff > 2 and v_streak > 0 then
            if v_streak >= 3 and v_lost_at is null then
                v_lost := v_streak;
                v_lost_at := v_now;
            end if;
            v_streak := 0;
            v_changed := true;
        end if;
    end if;

    if v_changed then
        perform set_config('wave.allow_premium_write', '1', true);
        update public.profiles
           set streak_count = v_streak,
               freezes_left = v_freezes,
               freezes_refreshed_at = p.freezes_refreshed_at,
               lost_streak_count = v_lost,
               streak_lost_at = v_lost_at
         where tg_id = me;
    end if;

    v_daily := case when p.daily_actions_date = v_today then coalesce(p.daily_swipes_count, 0) else 0 end;

    return jsonb_build_object(
        'streak_count',      v_streak,
        'streak_best',       coalesce(p.streak_best, 0),
        'done_today',        v_done_today,
        'daily_actions',     least(3, v_daily),
        'daily_goal',        3,
        'freezes_left',      v_freezes,
        'freeze_pending',    v_freeze_pending,
        'can_restore',       (v_lost >= 3 and v_lost_at is not null and v_lost_at >= v_now - interval '24 hours'),
        'lost_streak_count', v_lost,
        'restore_until',     case when v_lost >= 3 and v_lost_at is not null then v_lost_at + interval '24 hours' else null end,
        'boost_until',       case when p.streak_boost_until is not null and p.streak_boost_until > v_now then p.streak_boost_until else null end,
        'extra_slot_until',  case when p.streak_extra_slot_until is not null and p.streak_extra_slot_until > v_now then p.streak_extra_slot_until else null end,
        'priority_active',   (v_streak >= 3),
        'timezone',          public._safe_tz(p.timezone)
    );
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.my_streak() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_streak() TO authenticated;


-- 7. Серверное восстановление серии после оплаты 35 Stars (для будущего вебхука)
CREATE OR REPLACE FUNCTION public.restore_streak_paid(
    p_tg_id bigint,
    p_provider_charge_id text DEFAULT NULL,
    p_amount integer DEFAULT 35,
    p_currency text DEFAULT 'XTR'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    p public.profiles%rowtype;
    v_existing public.premium_orders%rowtype;
    v_now timestamptz := now();
    v_today date;
    v_restored integer;
begin
    if p_tg_id is null then
        return jsonb_build_object('ok', false, 'error', 'invalid_args');
    end if;

    perform pg_advisory_xact_lock(hashtext('streak_restore:' || p_tg_id::text));

    if p_provider_charge_id is not null then
        select * into v_existing
          from public.premium_orders
         where provider_charge_id = p_provider_charge_id;
        if found then
            return jsonb_build_object('ok', true, 'duplicate', true);
        end if;
    end if;

    select * into p
      from public.profiles
     where tg_id = p_tg_id
     for update;

    if not found then
        return jsonb_build_object('ok', false, 'error', 'profile_not_found');
    end if;

    if coalesce(p.lost_streak_count, 0) < 3
       or p.streak_lost_at is null
       or p.streak_lost_at < v_now - interval '24 hours' then
        return jsonb_build_object('ok', false, 'error', 'restore_window_expired');
    end if;

    v_today := public._local_today(p.timezone);
    v_restored := p.lost_streak_count + 1;

    perform set_config('wave.allow_premium_write', '1', true);
    update public.profiles
       set streak_count = v_restored,
           streak_best = greatest(coalesce(streak_best, 0), v_restored),
           last_streak_date = v_today,
           daily_actions_date = v_today,
           daily_swipes_count = greatest(coalesce(daily_swipes_count, 0), 3),
           lost_streak_count = 0,
           streak_lost_at = NULL,
           updated_at = v_now
     where tg_id = p_tg_id;

    insert into public.premium_orders (
        tg_id, plan, days, source, provider_charge_id, amount, currency, starts_at, ends_at
    ) values (
        p_tg_id,
        'streak_restore',
        1,
        'telegram_stars',
        nullif(btrim(coalesce(p_provider_charge_id, '')), ''),
        p_amount,
        coalesce(nullif(btrim(coalesce(p_currency, '')), ''), 'XTR'),
        v_now,
        v_now + interval '1 day'
    );

    return jsonb_build_object('ok', true, 'duplicate', false, 'streak_count', v_restored);
end;
$function$;

REVOKE ALL ON FUNCTION public.restore_streak_paid(bigint, text, integer, text) FROM PUBLIC, anon, authenticated;


-- 8. Dev-утилита для тестирования любых состояний серии из SQL Editor
--    Примеры:
--      SELECT public.dev_set_streak(1117178124, 5, true, 2, 0);   -- 5 дней, сегодня засчитано, 2 заморозки
--      SELECT public.dev_set_streak(1117178124, 7, true, 2, 0);   -- 7 дней (+ мини-буст на 24ч)
--      SELECT public.dev_set_streak(1117178124, 14, true, 2, 0);  -- 14 дней (+1 слот на 3 дня)
--      SELECT public.dev_set_streak(1117178124, 0, false, 0, 8);  -- сгорела серия 8 дней (баннер восстановления 35 ★)
CREATE OR REPLACE FUNCTION public.dev_set_streak(
    p_me bigint,
    p_days integer DEFAULT 5,
    p_done_today boolean DEFAULT true,
    p_freezes integer DEFAULT NULL,
    p_lost integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_tz text;
    v_today date;
    v_now timestamptz := now();
    v_days integer := greatest(0, coalesce(p_days, 0));
    v_lost integer := greatest(0, coalesce(p_lost, 0));
begin
    select timezone into v_tz from public.profiles where tg_id = p_me;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'profile_not_found');
    end if;

    v_today := public._local_today(v_tz);
    perform set_config('wave.allow_premium_write', '1', true);

    update public.profiles
       set streak_count = v_days,
           streak_best = greatest(coalesce(streak_best, 0), v_days, v_lost),
           last_streak_date = case
               when v_days <= 0 then NULL
               when coalesce(p_done_today, true) then v_today
               else v_today - 1
           end,
           daily_actions_date = v_today,
           daily_swipes_count = case when coalesce(p_done_today, true) and v_days > 0 then 3 else 0 end,
           freezes_left = coalesce(p_freezes, freezes_left),
           lost_streak_count = v_lost,
           streak_lost_at = case when v_lost >= 3 then v_now else NULL end,
           streak_boost_until = case when v_days >= 7 and v_days < 14 then v_now + interval '24 hours' else NULL end,
           streak_extra_slot_until = case when v_days >= 14 then v_now + interval '3 days' else NULL end,
           streak_push_date = NULL
     where tg_id = p_me;

    return jsonb_build_object('ok', true, 'streak_count', v_days, 'lost_streak_count', v_lost);
end;
$function$;

REVOKE ALL ON FUNCTION public.dev_set_streak(bigint, integer, boolean, integer, integer) FROM PUBLIC, anon, authenticated;


-- 9. Обновляем wave_max_slots(uid): 3 (Free) / 5 (Premium) + 1 временный слот на 3 дня за 14д серии
CREATE OR REPLACE FUNCTION public.wave_max_slots(p_user bigint)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    select coalesce(
        (select (case when p.premium_until is not null and p.premium_until > now() then 5 else 3 end)
              + (case when p.streak_extra_slot_until is not null and p.streak_extra_slot_until > now() then 1 else 0 end)
           from public.profiles p
          where p.tg_id = p_user),
        3
    );
$function$;

REVOKE ALL ON FUNCTION public.wave_max_slots(bigint) FROM PUBLIC, anon, authenticated;


-- 10. Обновляем wave_status(): динамический max с учётом +1 слота серии
CREATE OR REPLACE FUNCTION public.wave_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_until timestamptz;
    v_incog boolean := false;
    v_prem boolean := false;
    v_extra boolean := false;
    v_streak int := 0;
begin
    if me is not null then
        select p.premium_until,
               coalesce(p.is_incognito, false),
               (p.streak_extra_slot_until is not null and p.streak_extra_slot_until > now()),
               coalesce(p.streak_count, 0)
          into v_until, v_incog, v_extra, v_streak
          from public.profiles p
         where p.tg_id = me;
        v_prem := v_until is not null and v_until > now();
        if not v_prem then
            v_incog := false;
        end if;
    end if;

    return jsonb_build_object(
        'used',          public._active_count(me),
        'max',           (case when v_prem then 5 else 3 end) + (case when v_extra then 1 else 0 end),
        'is_premium',    v_prem,
        'premium_until', case when v_prem then v_until else null end,
        'is_incognito',  v_incog,
        'streak_count',  v_streak,
        'incoming',      (select count(*) from public.waves w
                           where w.to_id = me and w.status = 'pending'
                             and not exists (select 1 from public.blocks bl
                                              where (bl.user_id = me and bl.target_id = w.from_id)
                                                 or (bl.user_id = w.from_id and bl.target_id = me))),
        'unread',        (select count(*) from public.notifications where user_id = me and read_at is null)
    );
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.wave_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wave_status() TO authenticated;


-- 11. Обновляем grant_premium() и dev_set_premium(): при выдаче Premium даём >= 2 заморозки
CREATE OR REPLACE FUNCTION public.grant_premium(
    p_tg_id bigint,
    p_days integer,
    p_plan text DEFAULT 'month_1',
    p_source text DEFAULT 'admin',
    p_provider_charge_id text DEFAULT NULL,
    p_amount integer DEFAULT NULL,
    p_currency text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_existing public.premium_orders%rowtype;
    v_cur_until timestamptz;
    v_starts timestamptz;
    v_ends timestamptz;
begin
    if p_tg_id is null or p_days is null or p_days <= 0 or p_days > 3650 then
        return jsonb_build_object('ok', false, 'error', 'invalid_args');
    end if;

    perform pg_advisory_xact_lock(hashtext('premium:' || p_tg_id::text));

    if p_provider_charge_id is not null then
        select * into v_existing
          from public.premium_orders
         where provider_charge_id = p_provider_charge_id;
        if found then
            return jsonb_build_object(
                'ok', true,
                'duplicate', true,
                'premium_until', v_existing.ends_at
            );
        end if;
    end if;

    select p.premium_until into v_cur_until
      from public.profiles p
     where p.tg_id = p_tg_id
     for update;

    if not found then
        return jsonb_build_object('ok', false, 'error', 'profile_not_found');
    end if;

    v_starts := greatest(coalesce(v_cur_until, now()), now());
    v_ends := v_starts + make_interval(days => p_days);

    perform set_config('wave.allow_premium_write', '1', true);

    update public.profiles
       set premium_until = v_ends,
           freezes_left = greatest(coalesce(freezes_left, 0), 2),
           freezes_refreshed_at = now(),
           updated_at = now()
     where tg_id = p_tg_id;

    insert into public.premium_orders (
        tg_id, plan, days, source, provider_charge_id, amount, currency, starts_at, ends_at
    ) values (
        p_tg_id,
        coalesce(nullif(btrim(p_plan), ''), 'month_1'),
        p_days,
        coalesce(nullif(btrim(p_source), ''), 'admin'),
        nullif(btrim(coalesce(p_provider_charge_id, '')), ''),
        p_amount,
        nullif(btrim(coalesce(p_currency, '')), ''),
        v_starts,
        v_ends
    );

    return jsonb_build_object(
        'ok', true,
        'duplicate', false,
        'premium_until', v_ends
    );
end;
$function$;

REVOKE ALL ON FUNCTION public.grant_premium(bigint, integer, text, text, text, integer, text) FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION public.dev_set_premium(p_me bigint, p_days integer DEFAULT 30)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_until timestamptz;
begin
    perform set_config('wave.allow_premium_write', '1', true);

    if p_days is null or p_days <= 0 then
        update public.profiles
           set premium_until = NULL,
               is_incognito = false,
               updated_at = now()
         where tg_id = p_me;
        return NULL;
    end if;

    v_until := now() + make_interval(days => least(p_days, 3650));
    update public.profiles
       set premium_until = v_until,
           freezes_left = greatest(coalesce(freezes_left, 0), 2),
           freezes_refreshed_at = now(),
           updated_at = now()
     where tg_id = p_me;
    return v_until;
end;
$function$;

REVOKE ALL ON FUNCTION public.dev_set_premium(bigint, integer) FROM PUBLIC, anon, authenticated;


-- 12. Интеграция засчёта активности в pass_profile, track_profile_views, send_wave, respond_wave
DROP FUNCTION IF EXISTS public.pass_profile(bigint);
CREATE OR REPLACE FUNCTION public.pass_profile(p_target bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
begin
    if me is null or p_target is null or me = p_target then
        return;
    end if;

    insert into public.passes (user_id, target_id, created_at)
    values (me, p_target, now())
    on conflict (user_id, target_id) do update
       set created_at = now();

    perform public._record_streak_activity(me, 1, false);
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.pass_profile(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pass_profile(bigint) TO authenticated;


CREATE OR REPLACE FUNCTION public.track_profile_views(p_items jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_day date := (now() AT TIME ZONE 'utc')::date;
    v_incognito boolean := false;
    v_batch_cnt integer := 0;
begin
    if me is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
        return;
    end if;

    select (p.is_incognito and p.premium_until is not null and p.premium_until > now())
      into v_incognito
      from public.profiles p
     where p.tg_id = me;

    if not found then
        return;
    end if;

    -- Считаем число валидных просмотров в пачке для личной серии «На волне»
    -- (даже в режиме невидимки просмотры в ленте засчитываются в серию, но не пишутся в profile_views других)
    select count(distinct (elem ->> 'target_id')::bigint)::int
      into v_batch_cnt
      from jsonb_array_elements(p_items) with ordinality as t(elem, ord)
     where ord <= 30
       and jsonb_typeof(elem) = 'object'
       and (elem ->> 'target_id') ~ '^-?[0-9]+$'
       and (elem ->> 'target_id')::bigint <> me;

    if v_batch_cnt > 0 then
        perform public._record_streak_activity(me, v_batch_cnt, false);
    end if;

    if coalesce(v_incognito, false) then
        return;
    end if;

    with parsed as (
        select
            (item ->> 'target_id')::bigint as target_id,
            bool_or(coalesce((item ->> 'lingered')::boolean, false)) as lingered,
            bool_or(coalesce((item ->> 'opened_photo')::boolean, false)) as opened_photo
          from (
              select elem as item
                from jsonb_array_elements(p_items) with ordinality as t(elem, ord)
               where ord <= 30
                 and jsonb_typeof(elem) = 'object'
                 and (elem ->> 'target_id') ~ '^-?[0-9]+$'
          ) raw
         group by 1
    )
    insert into public.profile_views (viewer_id, target_id, view_day, lingered, opened_photo)
    select me,
           x.target_id,
           v_day,
           (x.lingered or x.opened_photo),
           x.opened_photo
      from parsed x
      join public.profiles p on p.tg_id = x.target_id
     where x.target_id <> me
       and not p.is_hidden
    on conflict (viewer_id, target_id, view_day) do update
       set lingered     = public.profile_views.lingered or excluded.lingered,
           opened_photo = public.profile_views.opened_photo or excluded.opened_photo;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.track_profile_views(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.track_profile_views(jsonb) TO authenticated;


CREATE OR REPLACE FUNCTION public.send_wave(p_to bigint, p_message text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    msg text := nullif(left(btrim(coalesce(p_message, '')), 200), '');
    rev_id bigint;
    v_streak jsonb;
begin
    if me is null or p_to is null or me = p_to
       or not exists (select 1 from public.profiles where tg_id = me)
       or not exists (select 1 from public.profiles where tg_id = p_to) then
        return jsonb_build_object('result', 'invalid');
    end if;

    if exists (select 1 from public.blocks bl
                where (bl.user_id = me and bl.target_id = p_to)
                   or (bl.user_id = p_to and bl.target_id = me)) then
        return jsonb_build_object('result', 'blocked');
    end if;

    perform pg_advisory_xact_lock(least(me, p_to));
    perform pg_advisory_xact_lock(greatest(me, p_to));

    if exists (select 1 from public.waves where from_id = me and to_id = p_to) then
        return jsonb_build_object('result', 'exists');
    end if;

    select id into rev_id from public.waves where from_id = p_to and to_id = me and status = 'pending';

    if rev_id is null then
        insert into public.waves (from_id, to_id, message) values (me, p_to, msg);
        perform public._notify(p_to, 'like');
        v_streak := public._record_streak_activity(me, 1, true);
        return jsonb_build_object('result', 'sent', 'streak', v_streak);
    end if;

    if public._active_count(me) >= public.wave_max_slots(me) then
        insert into public.waves (from_id, to_id, message) values (me, p_to, msg);
        perform public._notify(p_to, 'like');
        v_streak := public._record_streak_activity(me, 1, true);
        return jsonb_build_object('result', 'liked_no_slot', 'streak', v_streak);
    end if;
    if public._active_count(p_to) >= public.wave_max_slots(p_to) then
        insert into public.waves (from_id, to_id, message) values (me, p_to, msg);
        perform public._notify(p_to, 'like');
        v_streak := public._record_streak_activity(me, 1, true);
        return jsonb_build_object('result', 'liked_target_full', 'streak', v_streak);
    end if;

    update public.waves set status = 'matched', resolved_at = now() where id = rev_id;
    insert into public.waves (from_id, to_id, message, status, resolved_at) values (me, p_to, msg, 'matched', now());
    perform public._notify(p_to, 'match', jsonb_build_object('name', (select name from public.profiles where tg_id = me)));
    v_streak := public._record_streak_activity(me, 1, true);
    return jsonb_build_object('result', 'matched', 'streak', v_streak);
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.send_wave(bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_wave(bigint, text) TO authenticated;


CREATE OR REPLACE FUNCTION public.respond_wave(p_wave_id bigint, p_accept boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    w public.waves%rowtype;
    v_streak jsonb;
begin
    select * into w from public.waves where id = p_wave_id and to_id = me and status = 'pending';
    if not found then return jsonb_build_object('result', 'gone'); end if;

    perform pg_advisory_xact_lock(least(me, w.from_id));
    perform pg_advisory_xact_lock(greatest(me, w.from_id));

    select * into w from public.waves where id = p_wave_id and to_id = me and status = 'pending' for update;
    if not found then return jsonb_build_object('result', 'gone'); end if;

    if exists (select 1 from public.blocks bl
                where (bl.user_id = me and bl.target_id = w.from_id)
                   or (bl.user_id = w.from_id and bl.target_id = me)) then
        delete from public.waves
         where (from_id = me and to_id = w.from_id) or (from_id = w.from_id and to_id = me);
        return jsonb_build_object('result', 'blocked');
    end if;

    if not p_accept then
        update public.waves set status = 'declined', resolved_at = now()
         where status = 'pending'
           and ((from_id = w.from_id and to_id = me) or (from_id = me and to_id = w.from_id));
        v_streak := public._record_streak_activity(me, 1, true);
        return jsonb_build_object('result', 'declined', 'streak', v_streak);
    end if;

    if public._active_count(me)        >= public.wave_max_slots(me)        then return jsonb_build_object('result', 'no_slots');    end if;
    if public._active_count(w.from_id) >= public.wave_max_slots(w.from_id) then return jsonb_build_object('result', 'target_full'); end if;

    update public.waves set status = 'matched', resolved_at = now()
     where status = 'pending'
       and ((from_id = w.from_id and to_id = me) or (from_id = me and to_id = w.from_id));
    perform public._notify(w.from_id, 'match', jsonb_build_object('name', (select name from public.profiles where tg_id = me)));
    v_streak := public._record_streak_activity(me, 1, true);
    return jsonb_build_object('result', 'matched', 'streak', v_streak);
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.respond_wave(bigint, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_wave(bigint, boolean) TO authenticated;


-- 13. Обновляем discover(): добавляем фоновый приоритет серии (+4 при >= 3 дн.) и мини-буст (+10 на 24ч)
CREATE OR REPLACE FUNCTION public.discover(
    p_intent text DEFAULT NULL::text,
    p_same_city boolean DEFAULT false,
    p_limit integer DEFAULT 30,
    p_offset integer DEFAULT 0,
    p_age_min integer DEFAULT NULL::integer,
    p_age_max integer DEFAULT NULL::integer,
    p_only_with_bio boolean DEFAULT false
)
RETURNS TABLE(
    id bigint,
    name text,
    age integer,
    gender text,
    city text,
    intents text[],
    shared text[],
    bio text,
    photo_path text,
    score numeric,
    distance_km integer,
    zone integer,
    last_seen_at timestamp with time zone,
    is_premium boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
declare
    v_me_id bigint := public._me();
    v_me record;
    v_city_key text;
    v_limit int := greatest(0, least(coalesce(p_limit, 30), 50));
    v_off int := greatest(0, coalesce(p_offset, 0));
    v_need int;
    v_sent int;
    v_cnt int;
    v_same_city boolean := coalesce(p_same_city, false);
    v_only_bio boolean := coalesce(p_only_with_bio, false);
    v_now timestamptz := now();
    v_streak_cutoff date := (v_now AT TIME ZONE 'utc')::date - 2;
    v_pass_cutoff timestamptz := v_now - public.wave_pass_ttl();
    v_t24h timestamptz := v_now - interval '24 hours';
    v_t3d  timestamptz := v_now - interval '3 days';
    v_t7d  timestamptz := v_now - interval '7 days';
    v_t30d timestamptz := v_now - interval '30 days';
    z record;
begin
    if v_me_id is null or v_limit = 0 then
        return;
    end if;

    select p.tg_id, p.gender, p.looking, p.age,
           coalesce(p.intents, array[]::text[]) as intents,
           coalesce(p.city_key, public._city_key(p.city)) as city_key,
           p.geog
      into v_me
      from public.profiles p
     where p.tg_id = v_me_id;

    if not found then
        return;
    end if;

    v_city_key := v_me.city_key;
    v_need := v_limit;

    -- ЗОНА 0: свой город
    if v_city_key is not null then
        return query
        with cand as (
            select p.tg_id, p.name, p.age, p.gender, p.city, p.intents, p.bio, p.photo_path, p.last_seen_at,
                   (p.premium_until is not null and p.premium_until > v_now) as is_prem,
                   (case when p.streak_count >= 3 and p.last_streak_date >= v_streak_cutoff then 4 else 0 end)
                   + (case when p.streak_boost_until is not null and p.streak_boost_until > v_now then 10 else 0 end) as streak_bonus,
                   array(select distinct i from unnest(p.intents) as i where i = any(v_me.intents)) as sh,
                   case
                       when p.last_seen_at >= v_t24h then 12
                       when p.last_seen_at >= v_t3d  then 7
                       when p.last_seen_at >= v_t7d  then 3
                       when p.last_seen_at >= v_t30d then 0
                       else -10
                   end as activity_bonus
              from public.profiles p
             where p.city_key = v_city_key
               and p.tg_id <> v_me.tg_id
               and not p.is_hidden
               and not (p.is_incognito and p.premium_until is not null and p.premium_until > v_now)
               and p.lat is not null
               and (v_me.looking = 'any' or v_me.looking = p.gender)
               and (p.looking = 'any' or p.looking = v_me.gender)
               and (p_intent is null or p.intents @> array[p_intent])
               and (p_age_min is null or p.age >= p_age_min)
               and (p_age_max is null or p.age <= p_age_max)
               and (not v_only_bio or nullif(btrim(coalesce(p.bio, '')), '') is not null)
               and not exists (select 1 from public.blocks b where b.user_id = v_me.tg_id and b.target_id = p.tg_id)
               and not exists (select 1 from public.blocks b where b.user_id = p.tg_id and b.target_id = v_me.tg_id)
               and not exists (select 1 from public.passes x where x.user_id = v_me.tg_id and x.target_id = p.tg_id and x.created_at > v_pass_cutoff)
               and not exists (select 1 from public.waves w where w.from_id = v_me.tg_id and w.to_id = p.tg_id)
               and not exists (select 1 from public.waves w where w.from_id = p.tg_id and w.to_id = v_me.tg_id)
        )
        select c.tg_id, c.name, c.age, c.gender, c.city, c.intents, c.sh, c.bio, c.photo_path,
               (cardinality(c.sh) * 10 + c.activity_bonus + c.streak_bonus + (case when c.is_prem then 12 else 0 end) - abs(c.age - v_me.age) * 0.5)::numeric as sc,
               0::int,
               0::int,
               c.last_seen_at,
               c.is_prem
          from cand c
         order by sc desc, c.last_seen_at desc
         limit v_need offset v_off;

        get diagnostics v_sent = row_count;
        if v_sent >= v_need or v_same_city then
            return;
        end if;
        if v_sent > 0 then
            v_need := v_need - v_sent;
            v_off := 0;
        elsif v_off > 0 then
            select count(*)::int into v_cnt
              from public.profiles p
             where p.city_key = v_city_key
               and p.tg_id <> v_me.tg_id
               and not p.is_hidden
               and not (p.is_incognito and p.premium_until is not null and p.premium_until > v_now)
               and p.lat is not null
               and (v_me.looking = 'any' or v_me.looking = p.gender)
               and (p.looking = 'any' or p.looking = v_me.gender)
               and (p_intent is null or p.intents @> array[p_intent])
               and (p_age_min is null or p.age >= p_age_min)
               and (p_age_max is null or p.age <= p_age_max)
               and (not v_only_bio or nullif(btrim(coalesce(p.bio, '')), '') is not null)
               and not exists (select 1 from public.blocks b where b.user_id = v_me.tg_id and b.target_id = p.tg_id)
               and not exists (select 1 from public.blocks b where b.user_id = p.tg_id and b.target_id = v_me.tg_id)
               and not exists (select 1 from public.passes x where x.user_id = v_me.tg_id and x.target_id = p.tg_id and x.created_at > v_pass_cutoff)
               and not exists (select 1 from public.waves w where w.from_id = v_me.tg_id and w.to_id = p.tg_id)
               and not exists (select 1 from public.waves w where w.from_id = p.tg_id and w.to_id = v_me.tg_id);
            v_off := greatest(0, v_off - coalesce(v_cnt, 0));
        end if;
    elsif v_same_city then
        return;
    end if;

    if v_me.geog is null then
        return;
    end if;

    -- ЗОНЫ 1–3: радиусы 60 / 150 / 300 км
    for z in
        select * from (values
            (1, -1,  60,      0.0::double precision,  62500.0::double precision),
            (2, 60, 150,  57500.0::double precision, 152500.0::double precision),
            (3, 150, 300, 147500.0::double precision, 302500.0::double precision)
        ) as t(zone_num, min_d, max_d, inner_m, outer_m)
    loop
        return query
        with cand as (
            select p.tg_id, p.name, p.age, p.gender, p.city, p.intents, p.bio, p.photo_path, p.last_seen_at,
                   (p.premium_until is not null and p.premium_until > v_now) as is_prem,
                   (case when p.streak_count >= 3 and p.last_streak_date >= v_streak_cutoff then 4 else 0 end)
                   + (case when p.streak_boost_until is not null and p.streak_boost_until > v_now then 10 else 0 end) as streak_bonus,
                   (round(extensions.ST_Distance(p.geog, v_me.geog) / 5000.0::double precision) * 5)::int as dist,
                   array(select distinct i from unnest(p.intents) as i where i = any(v_me.intents)) as sh,
                   case
                       when p.last_seen_at >= v_t24h then 12
                       when p.last_seen_at >= v_t3d  then 7
                       when p.last_seen_at >= v_t7d  then 3
                       when p.last_seen_at >= v_t30d then 0
                       else -10
                   end as activity_bonus
              from public.profiles p
             where p.geog is not null
               and not p.is_hidden
               and not (p.is_incognito and p.premium_until is not null and p.premium_until > v_now)
               and p.tg_id <> v_me.tg_id
               and p.city_key is distinct from v_city_key
               and extensions.ST_DWithin(p.geog, v_me.geog, z.outer_m)
               and (z.inner_m = 0 or not extensions.ST_DWithin(p.geog, v_me.geog, z.inner_m))
               and (v_me.looking = 'any' or v_me.looking = p.gender)
               and (p.looking = 'any' or p.looking = v_me.gender)
               and (p_intent is null or p.intents @> array[p_intent])
               and (p_age_min is null or p.age >= p_age_min)
               and (p_age_max is null or p.age <= p_age_max)
               and (not v_only_bio or nullif(btrim(coalesce(p.bio, '')), '') is not null)
               and not exists (select 1 from public.blocks b where b.user_id = v_me.tg_id and b.target_id = p.tg_id)
               and not exists (select 1 from public.blocks b where b.user_id = p.tg_id and b.target_id = v_me.tg_id)
               and not exists (select 1 from public.passes x where x.user_id = v_me.tg_id and x.target_id = p.tg_id and x.created_at > v_pass_cutoff)
               and not exists (select 1 from public.waves w where w.from_id = v_me.tg_id and w.to_id = p.tg_id)
               and not exists (select 1 from public.waves w where w.from_id = p.tg_id and w.to_id = v_me.tg_id)
        )
        select c.tg_id, c.name, c.age, c.gender, c.city, c.intents, c.sh, c.bio, c.photo_path,
               (cardinality(c.sh) * 10 + c.activity_bonus + c.streak_bonus + (case when c.is_prem then 12 else 0 end) - abs(c.age - v_me.age) * 0.5)::numeric as sc,
               c.dist,
               z.zone_num,
               c.last_seen_at,
               c.is_prem
          from cand c
         where c.dist > z.min_d and c.dist <= z.max_d
         order by sc desc, c.last_seen_at desc
         limit v_need offset v_off;

        get diagnostics v_sent = row_count;
        if v_sent >= v_need then
            return;
        end if;
        if v_sent > 0 then
            v_need := v_need - v_sent;
            v_off := 0;
        elsif v_off > 0 then
            select count(*)::int into v_cnt
              from public.profiles p
             where p.geog is not null
               and not p.is_hidden
               and not (p.is_incognito and p.premium_until is not null and p.premium_until > v_now)
               and p.tg_id <> v_me.tg_id
               and p.city_key is distinct from v_city_key
               and extensions.ST_DWithin(p.geog, v_me.geog, z.outer_m)
               and (z.inner_m = 0 or not extensions.ST_DWithin(p.geog, v_me.geog, z.inner_m))
               and (v_me.looking = 'any' or v_me.looking = p.gender)
               and (p.looking = 'any' or p.looking = v_me.gender)
               and (p_intent is null or p.intents @> array[p_intent])
               and (p_age_min is null or p.age >= p_age_min)
               and (p_age_max is null or p.age <= p_age_max)
               and (not v_only_bio or nullif(btrim(coalesce(p.bio, '')), '') is not null)
               and not exists (select 1 from public.blocks b where b.user_id = v_me.tg_id and b.target_id = p.tg_id)
               and not exists (select 1 from public.blocks b where b.user_id = p.tg_id and b.target_id = v_me.tg_id)
               and not exists (select 1 from public.passes x where x.user_id = v_me.tg_id and x.target_id = p.tg_id and x.created_at > v_pass_cutoff)
               and not exists (select 1 from public.waves w where w.from_id = v_me.tg_id and w.to_id = p.tg_id)
               and not exists (select 1 from public.waves w where w.from_id = p.tg_id and w.to_id = v_me.tg_id)
               and (round(extensions.ST_Distance(p.geog, v_me.geog) / 5000.0::double precision) * 5)::int > z.min_d
               and (round(extensions.ST_Distance(p.geog, v_me.geog) / 5000.0::double precision) * 5)::int <= z.max_d;
            v_off := greatest(0, v_off - coalesce(v_cnt, 0));
        end if;
    end loop;

    -- ЗОНА 4: > 300 км
    return query
    with cand as (
        select p.tg_id, p.name, p.age, p.gender, p.city, p.intents, p.bio, p.photo_path, p.last_seen_at,
               (p.premium_until is not null and p.premium_until > v_now) as is_prem,
               (case when p.streak_count >= 3 and p.last_streak_date >= v_streak_cutoff then 4 else 0 end)
               + (case when p.streak_boost_until is not null and p.streak_boost_until > v_now then 10 else 0 end) as streak_bonus,
               (round(extensions.ST_Distance(p.geog, v_me.geog) / 5000.0::double precision) * 5)::int as dist,
               array(select distinct i from unnest(p.intents) as i where i = any(v_me.intents)) as sh,
               case
                   when p.last_seen_at >= v_t24h then 12
                   when p.last_seen_at >= v_t3d  then 7
                   when p.last_seen_at >= v_t7d  then 3
                   when p.last_seen_at >= v_t30d then 0
                   else -10
               end as activity_bonus
          from public.profiles p
         where p.geog is not null
           and not p.is_hidden
           and not (p.is_incognito and p.premium_until is not null and p.premium_until > v_now)
           and p.tg_id <> v_me.tg_id
           and p.city_key is distinct from v_city_key
           and not extensions.ST_DWithin(p.geog, v_me.geog, 297500.0::double precision)
           and (v_me.looking = 'any' or v_me.looking = p.gender)
           and (p.looking = 'any' or p.looking = v_me.gender)
           and (p_intent is null or p.intents @> array[p_intent])
           and (p_age_min is null or p.age >= p_age_min)
           and (p_age_max is null or p.age <= p_age_max)
           and (not v_only_bio or nullif(btrim(coalesce(p.bio, '')), '') is not null)
           and not exists (select 1 from public.blocks b where b.user_id = v_me.tg_id and b.target_id = p.tg_id)
           and not exists (select 1 from public.blocks b where b.user_id = p.tg_id and b.target_id = v_me.tg_id)
           and not exists (select 1 from public.passes x where x.user_id = v_me.tg_id and x.target_id = p.tg_id and x.created_at > v_pass_cutoff)
           and not exists (select 1 from public.waves w where w.from_id = v_me.tg_id and w.to_id = p.tg_id)
           and not exists (select 1 from public.waves w where w.from_id = p.tg_id and w.to_id = v_me.tg_id)
    )
    select c.tg_id, c.name, c.age, c.gender, c.city, c.intents, c.sh, c.bio, c.photo_path,
           (cardinality(c.sh) * 10 + c.activity_bonus + c.streak_bonus + (case when c.is_prem then 12 else 0 end) - abs(c.age - v_me.age) * 0.5)::numeric as sc,
           c.dist,
           4::int,
           c.last_seen_at,
           c.is_prem
      from cand c
     where c.dist > 300
     order by sc desc, c.last_seen_at desc
     limit v_need offset v_off;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) TO authenticated;


-- 14. Почасовая фоновая задача для пушей (21:00 — серия под угрозой, 10:00 — заморозка / оффер восстановления)
CREATE OR REPLACE FUNCTION public.process_streak_cron()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_now timestamptz := now();
    v_tz_rec record;
    v_u record;
    v_local_now timestamp;
    v_local_hour int;
    v_local_today date;
    v_risk_sent int := 0;
    v_frozen_sent int := 0;
    v_lost_sent int := 0;
    v_refreshed int := 0;
begin
    perform set_config('wave.allow_premium_write', '1', true);

    -- 1. Ежемесячное пополнение 2 заморозок для активных Premium-подписчиков
    update public.profiles
       set freezes_left = greatest(coalesce(freezes_left, 0), 2),
           freezes_refreshed_at = v_now
     where tg_id in (
         select tg_id from public.profiles
          where premium_until is not null
            and premium_until > v_now
            and (freezes_refreshed_at is null or freezes_refreshed_at < v_now - interval '30 days')
          limit 500
     );
    get diagnostics v_refreshed = row_count;

    -- 2. Обходим уникальные таймзоны активных серий
    for v_tz_rec in
        select distinct timezone as tz
          from public.profiles
         where streak_count >= 2
           and tg_id > 0
           and not is_hidden
    loop
        v_local_now := v_now AT TIME ZONE public._safe_tz(v_tz_rec.tz);
        v_local_hour := extract(hour from v_local_now)::int;
        v_local_today := v_local_now::date;

        -- 21:00 по локальному времени: серия под угрозой (осталось ~3 часа до полуночи)
        if v_local_hour = 21 then
            for v_u in
                select tg_id, streak_count
                  from public.profiles
                 where timezone = v_tz_rec.tz
                   and tg_id > 0
                   and not is_hidden
                   and streak_count >= 2
                   and last_streak_date = v_local_today - 1
                   and streak_push_date is distinct from v_local_today
                 limit 500
            loop
                update public.profiles
                   set streak_push_date = v_local_today
                 where tg_id = v_u.tg_id;

                perform public._send_streak_push(
                    v_u.tg_id,
                    'streak_risk',
                    jsonb_build_object('days', v_u.streak_count)
                );
                v_risk_sent := v_risk_sent + 1;
            end loop;

        -- 10:00 по локальному времени: вчера был пропуск (last_streak_date = today - 2)
        elsif v_local_hour = 10 then
            for v_u in
                select tg_id, streak_count, freezes_left
                  from public.profiles
                 where timezone = v_tz_rec.tz
                   and tg_id > 0
                   and not is_hidden
                   and streak_count >= 2
                   and last_streak_date = v_local_today - 2
                   and streak_push_date is distinct from v_local_today
                 limit 500
            loop
                if coalesce(v_u.freezes_left, 0) > 0 then
                    update public.profiles
                       set freezes_left = freezes_left - 1,
                           last_streak_date = v_local_today - 1,
                           streak_push_date = v_local_today
                     where tg_id = v_u.tg_id;

                    perform public._send_streak_push(
                        v_u.tg_id,
                        'streak_frozen',
                        jsonb_build_object('days', v_u.streak_count, 'freezes', v_u.freezes_left - 1)
                    );
                    v_frozen_sent := v_frozen_sent + 1;
                elsif v_u.streak_count >= 3 then
                    update public.profiles
                       set lost_streak_count = v_u.streak_count,
                           streak_lost_at = v_now,
                           streak_count = 0,
                           streak_push_date = v_local_today
                     where tg_id = v_u.tg_id;

                    perform public._send_streak_push(
                        v_u.tg_id,
                        'streak_lost',
                        jsonb_build_object('days', v_u.streak_count)
                    );
                    v_lost_sent := v_lost_sent + 1;
                else
                    update public.profiles
                       set streak_count = 0,
                           streak_push_date = v_local_today
                     where tg_id = v_u.tg_id;
                end if;
            end loop;
        end if;
    end loop;

    return jsonb_build_object(
        'risk_sent', v_risk_sent,
        'frozen_sent', v_frozen_sent,
        'lost_sent', v_lost_sent,
        'freezes_refreshed', v_refreshed
    );
end;
$function$;

REVOKE ALL ON FUNCTION public.process_streak_cron() FROM PUBLIC, anon, authenticated;

-- Планируем ежечасную задачу wave-streak-cron (в :00 каждого часа)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
        IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'wave-streak-cron') THEN
            PERFORM cron.unschedule('wave-streak-cron');
        END IF;
        PERFORM cron.schedule('wave-streak-cron', '0 * * * *', 'SELECT public.process_streak_cron();');
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Не удалось запланировать wave-streak-cron: %', SQLERRM;
END $$;
