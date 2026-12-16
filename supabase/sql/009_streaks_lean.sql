-- ============================================================================
-- Wave — Миграция 009: Упрощение серий (чистый огонёк + заморозки Premium + 35 ★)
--
-- Что делает:
--   1. Обновляет защитный триггер `_profile_premium_guard()` и удаляет лишние
--      колонки наград прогресса из `public.profiles`:
--      `streak_boost_until`, `streak_extra_slot_until`.
--   2. Упрощает `_record_streak_activity()`, `my_streak()` и `dev_set_streak()`:
--      оставляет только чистый счётчик серии, авто-заморозки (2/мес в Premium)
--      и 24-часовое окно восстановления за 35 ★. Без бустов, доп. слотов и этапов.
--   3. Возвращает чистые `wave_max_slots(uid)`, `wave_status()` и `discover()`:
--      приоритет в ленте (+12) и 5 слотов снова принадлежат только Wave Premium.
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor в чистой вкладке целиком.
-- ============================================================================

-- 1. Обновляем защитный триггер ДО удаления колонок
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


-- 2. Обновляем функции, которые ссылались на удаляемые колонки (до DROP COLUMN)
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
    v_frozen_used boolean := false;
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

    -- Уже засчитано сегодня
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

    -- Порог: 3 действия в ленте ИЛИ 1 лайк/ответ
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

    -- День засчитан
    if p.last_streak_date is null then
        v_streak := 1;
    else
        v_diff := v_today - p.last_streak_date;
        if v_diff <= 0 then
            v_streak := greatest(1, v_streak);
        elsif v_diff = 1 then
            v_streak := greatest(0, v_streak) + 1;
            v_lost := 0;
            v_lost_at := NULL;
        elsif v_diff = 2 then
            if v_freezes > 0 and v_streak > 0 then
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
            if v_streak >= 3 and v_lost_at is null then
                v_lost := v_streak;
                v_lost_at := v_now;
            end if;
            v_streak := 1;
        end if;
    end if;

    v_best := greatest(v_best, v_streak);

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
           streak_lost_at = v_lost_at
     where tg_id = p_user;

    return jsonb_build_object(
        'credited', true,
        'done_today', true,
        'streak_count', v_streak,
        'streak_best', v_best,
        'freezes_left', v_freezes,
        'frozen_used', v_frozen_used
    );
end;
$function$;

REVOKE ALL ON FUNCTION public._record_streak_activity(bigint, integer, boolean) FROM PUBLIC, anon, authenticated;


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

    if v_is_prem and (p.freezes_refreshed_at is null or p.freezes_refreshed_at < v_now - interval '30 days') then
        v_freezes := greatest(v_freezes, 2);
        p.freezes_refreshed_at := v_now;
        v_changed := true;
    end if;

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
        'timezone',          public._safe_tz(p.timezone)
    );
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.my_streak() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_streak() TO authenticated;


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
           streak_push_date = NULL
     where tg_id = p_me;

    return jsonb_build_object('ok', true, 'streak_count', v_days, 'lost_streak_count', v_lost);
end;
$function$;

REVOKE ALL ON FUNCTION public.dev_set_streak(bigint, integer, boolean, integer, integer) FROM PUBLIC, anon, authenticated;


-- 3. Чистые слоты (только 3 Free / 5 Premium) и чистый discover() (приоритет только у Premium)
CREATE OR REPLACE FUNCTION public.wave_max_slots(p_user bigint)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    select case when public._is_premium(p_user) then 5 else 3 end;
$function$;

REVOKE ALL ON FUNCTION public.wave_max_slots(bigint) FROM PUBLIC, anon, authenticated;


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
    v_streak int := 0;
begin
    if me is not null then
        select p.premium_until,
               coalesce(p.is_incognito, false),
               coalesce(p.streak_count, 0)
          into v_until, v_incog, v_streak
          from public.profiles p
         where p.tg_id = me;
        v_prem := v_until is not null and v_until > now();
        if not v_prem then
            v_incog := false;
        end if;
    end if;

    return jsonb_build_object(
        'used',          public._active_count(me),
        'max',           case when v_prem then 5 else 3 end,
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
               (cardinality(c.sh) * 10 + c.activity_bonus + (case when c.is_prem then 12 else 0 end) - abs(c.age - v_me.age) * 0.5)::numeric as sc,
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
               (cardinality(c.sh) * 10 + c.activity_bonus + (case when c.is_prem then 12 else 0 end) - abs(c.age - v_me.age) * 0.5)::numeric as sc,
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
           (cardinality(c.sh) * 10 + c.activity_bonus + (case when c.is_prem then 12 else 0 end) - abs(c.age - v_me.age) * 0.5)::numeric as sc,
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


-- 4. Удаляем лишние колонки наград прогресса из public.profiles
ALTER TABLE public.profiles
    DROP COLUMN IF EXISTS streak_boost_until,
    DROP COLUMN IF EXISTS streak_extra_slot_until;
