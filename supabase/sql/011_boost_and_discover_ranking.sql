-- ============================================================================
-- Wave — Миграция 011: Буст анкеты (Premium, 1 раз/день на 30 мин) и
--                      исправление ранжирования ленты discover()
--
-- Что делает:
--   1. Добавляет в `public.profiles` колонки `boost_until` и `boost_started_at`
--      + partial-индекс `idx_profiles_boost_until`.
--   2. Обновляет защитный триггер `_profile_premium_guard()`:
--      - защищает `boost_until` и `boost_started_at` от клиентских записей;
--      - запрещает скрывать анкету (`is_hidden = true`), пока активен буст
--        (ошибка `boost_active`, чтобы не было конфликта состояний).
--   3. Обновляет `set_incognito()`: запрещает включать невидимку во время
--      активного буста (`error: 'boost_active'`).
--   4. Добавляет клиентский RPC `activate_boost()` (Premium, 1 раз в 24 часа
--      на 30 минут, с защитой от конфликтов: `is_hidden`, `is_incognito`,
--      `already_active`, `cooldown`, `premium_required`).
--   5. Обновляет `wave_status()`: возвращает поля `boost_until`,
--      `boost_started_at`, `boost_next_at`, `boost_views` и `streak_done_today`.
--   6. Исправляет ранжирование `discover()`:
--      - эшелоны `rank_tier`:
--          3 = жёсткий активный буст (Premium + boost_until > now(), внутри по sc)
--          2 = живые анкеты (< 30д) с общими интересами (shared > 0)
--          1 = живые анкеты (< 30д) без общих интересов
--          0 = неактивные (> 30д)
--      - баланс интересов и свежести внутри эшелона:
--          shared * 20 + activity (<24ч:+24, <3д:+16, <7д:+8, <30д:0, >30д:-40)
--          + premium (+10) - least(abs(age_diff) * 0.5, 5.0)
--        -> «2 общих + был сегодня» (64) > «3 общих + 2 недели назад» (60)
--        -> «0 общих + сегодня + Premium» (tier 1) никогда не перебивает
--           живую анкету с общими интересами (tier 2)
--        -> штраф за возраст ограничен -5.0.
--   7. Добавляет dev-утилиту `dev_reset_boost(p_me, p_active_minutes)`.
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor в чистой вкладке целиком.
-- ============================================================================

-- 1. Колонки и индекс для буста анкеты
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS boost_until      timestamptz,
    ADD COLUMN IF NOT EXISTS boost_started_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_profiles_boost_until
    ON public.profiles (boost_until DESC)
    WHERE boost_until IS NOT NULL;


-- 2. Обновляем защитный триггер `_profile_premium_guard()`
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
            NEW.boost_until := NULL;
            NEW.boost_started_at := NULL;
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
            NEW.boost_until := OLD.boost_until;
            NEW.boost_started_at := OLD.boost_started_at;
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

            -- Нельзя скрывать анкету, пока активен буст (защита от конфликта состояний)
            if NEW.is_hidden
               and OLD.boost_until is not null
               and OLD.boost_until > now()
               and OLD.premium_until is not null
               and OLD.premium_until > now() then
                raise exception 'boost_active' using errcode = 'P0001';
            end if;
        end if;
    end if;

    if NEW.is_incognito and (NEW.premium_until is null or NEW.premium_until <= now()) then
        NEW.is_incognito := false;
    end if;

    if NEW.boost_until is not null and (NEW.premium_until is null or NEW.premium_until <= now()) then
        NEW.boost_until := NULL;
    end if;

    return NEW;
end;
$function$;

REVOKE ALL ON FUNCTION public._profile_premium_guard() FROM PUBLIC, anon, authenticated;


-- 3. Обновляем `set_incognito()` с защитой от конфликта с активным бустом
CREATE OR REPLACE FUNCTION public.set_incognito(p_on boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_want boolean := coalesce(p_on, false);
    v_prem boolean := false;
    v_boost_until timestamptz;
    v_now timestamptz := now();
begin
    if me is null then
        return jsonb_build_object('ok', false, 'error', 'unauthorized', 'is_incognito', false);
    end if;

    select (p.premium_until is not null and p.premium_until > v_now),
           p.boost_until
      into v_prem, v_boost_until
      from public.profiles p
     where p.tg_id = me
     for update;

    if not found then
        return jsonb_build_object('ok', false, 'error', 'profile_not_found', 'is_incognito', false);
    end if;

    if v_want and not v_prem then
        return jsonb_build_object('ok', false, 'error', 'premium_required', 'is_incognito', false);
    end if;

    if v_want and v_boost_until is not null and v_boost_until > v_now then
        return jsonb_build_object(
            'ok', false,
            'error', 'boost_active',
            'is_incognito', false,
            'boost_until', v_boost_until
        );
    end if;

    update public.profiles
       set is_incognito = v_want,
           updated_at = v_now
     where tg_id = me;

    return jsonb_build_object('ok', true, 'is_incognito', v_want);
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.set_incognito(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_incognito(boolean) TO authenticated;


-- 4. Новый RPC: активация буста анкеты (Premium, 1 раз в 24 часа на 30 минут)
CREATE OR REPLACE FUNCTION public.activate_boost()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    p public.profiles%rowtype;
    v_now timestamptz := now();
    v_duration constant interval := interval '30 minutes';
    v_cooldown constant interval := interval '24 hours';
    v_until timestamptz;
    v_next timestamptz;
begin
    if me is null then
        return jsonb_build_object('ok', false, 'error', 'unauthorized');
    end if;

    select * into p
      from public.profiles
     where tg_id = me
     for update;

    if not found then
        return jsonb_build_object('ok', false, 'error', 'profile_not_found');
    end if;

    if p.premium_until is null or p.premium_until <= v_now then
        return jsonb_build_object('ok', false, 'error', 'premium_required');
    end if;

    if coalesce(p.is_hidden, false) then
        return jsonb_build_object('ok', false, 'error', 'profile_hidden');
    end if;

    if coalesce(p.is_incognito, false) then
        return jsonb_build_object('ok', false, 'error', 'incognito_active');
    end if;

    if p.boost_until is not null and p.boost_until > v_now then
        return jsonb_build_object(
            'ok', false,
            'error', 'already_active',
            'boost_until', p.boost_until,
            'boost_started_at', p.boost_started_at,
            'boost_next_at', coalesce(p.boost_started_at, v_now) + v_cooldown
        );
    end if;

    if p.boost_started_at is not null and p.boost_started_at + v_cooldown > v_now then
        return jsonb_build_object(
            'ok', false,
            'error', 'cooldown',
            'boost_started_at', p.boost_started_at,
            'boost_next_at', p.boost_started_at + v_cooldown
        );
    end if;

    v_until := v_now + v_duration;
    v_next := v_now + v_cooldown;

    perform set_config('wave.allow_premium_write', '1', true);
    update public.profiles
       set boost_started_at = v_now,
           boost_until = v_until,
           last_seen_at = v_now
     where tg_id = me;

    return jsonb_build_object(
        'ok', true,
        'boost_until', v_until,
        'boost_started_at', v_now,
        'boost_next_at', v_next,
        'boost_views', 0,
        'duration_sec', 1800
    );
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.activate_boost() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_boost() TO authenticated;


-- 5. Обновляем `wave_status()`: добавляем поля буста и `streak_done_today`
CREATE OR REPLACE FUNCTION public.wave_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_now timestamptz := now();
    v_until timestamptz;
    v_incog boolean := false;
    v_prem boolean := false;
    v_streak int := 0;
    v_last_streak_date date;
    v_tz text;
    v_done_today boolean := false;
    v_boost_until timestamptz;
    v_boost_started_at timestamptz;
    v_boost_active_until timestamptz;
    v_boost_next_at timestamptz;
    v_boost_views int := 0;
begin
    if me is not null then
        select p.premium_until,
               coalesce(p.is_incognito, false),
               coalesce(p.streak_count, 0),
               p.last_streak_date,
               p.timezone,
               p.boost_until,
               p.boost_started_at
          into v_until, v_incog, v_streak, v_last_streak_date, v_tz, v_boost_until, v_boost_started_at
          from public.profiles p
         where p.tg_id = me;

        v_prem := v_until is not null and v_until > v_now;
        if not v_prem then
            v_incog := false;
        end if;

        if v_last_streak_date is not null then
            v_done_today := (v_last_streak_date = public._local_today(v_tz));
        end if;

        if v_prem and v_boost_until is not null and v_boost_until > v_now then
            v_boost_active_until := v_boost_until;
        end if;

        if v_boost_started_at is not null and v_boost_started_at + interval '24 hours' > v_now then
            v_boost_next_at := v_boost_started_at + interval '24 hours';
            select count(*)::int
              into v_boost_views
              from public.profile_views pv
             where pv.target_id = me
               and pv.created_at >= v_boost_started_at
               and pv.created_at <= coalesce(v_boost_until, v_boost_started_at + interval '30 minutes') + interval '5 minutes';
        else
            v_boost_started_at := NULL;
        end if;
    end if;

    return jsonb_build_object(
        'used',              public._active_count(me),
        'max',               case when v_prem then 5 else 3 end,
        'is_premium',        v_prem,
        'premium_until',     case when v_prem then v_until else null end,
        'is_incognito',      v_incog,
        'streak_count',      v_streak,
        'streak_done_today', v_done_today,
        'boost_until',       v_boost_active_until,
        'boost_started_at',  v_boost_started_at,
        'boost_next_at',     v_boost_next_at,
        'boost_views',       coalesce(v_boost_views, 0),
        'incoming',          (select count(*) from public.waves w
                               where w.to_id = me and w.status = 'pending'
                                 and not exists (select 1 from public.blocks bl
                                                  where (bl.user_id = me and bl.target_id = w.from_id)
                                                     or (bl.user_id = w.from_id and bl.target_id = me))),
        'unread',            (select count(*) from public.notifications where user_id = me and read_at is null)
    );
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.wave_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wave_status() TO authenticated;


-- 6. Обновляем `discover()`: жёсткий буст + приоритет активных анкет по интересам + лимит штрафа за возраст -5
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
                   (p.premium_until is not null and p.premium_until > v_now
                    and p.boost_until is not null and p.boost_until > v_now) as is_boosted,
                   array(select distinct i from unnest(p.intents) as i where i = any(v_me.intents)) as sh,
                   case
                       when p.last_seen_at >= v_t24h then 24
                       when p.last_seen_at >= v_t3d  then 16
                       when p.last_seen_at >= v_t7d  then 8
                       when p.last_seen_at >= v_t30d then 0
                       else -40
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
        ),
        ranked as (
            select c.*,
                   case
                       when c.is_boosted then 3
                       when c.last_seen_at >= v_t30d and cardinality(c.sh) > 0 then 2
                       when c.last_seen_at >= v_t30d then 1
                       else 0
                   end as rank_tier,
                   (cardinality(c.sh) * 20
                    + c.activity_bonus
                    + (case when c.is_prem then 10 else 0 end)
                    - least(abs(c.age - v_me.age) * 0.5, 5.0))::numeric as sc
              from cand c
        )
        select r.tg_id, r.name, r.age, r.gender, r.city, r.intents, r.sh, r.bio, r.photo_path,
               r.sc,
               0::int,
               0::int,
               r.last_seen_at,
               r.is_prem
          from ranked r
         order by r.rank_tier desc, r.sc desc, r.last_seen_at desc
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
                   (p.premium_until is not null and p.premium_until > v_now
                    and p.boost_until is not null and p.boost_until > v_now) as is_boosted,
                   (round(extensions.ST_Distance(p.geog, v_me.geog) / 5000.0::double precision) * 5)::int as dist,
                   array(select distinct i from unnest(p.intents) as i where i = any(v_me.intents)) as sh,
                   case
                       when p.last_seen_at >= v_t24h then 24
                       when p.last_seen_at >= v_t3d  then 16
                       when p.last_seen_at >= v_t7d  then 8
                       when p.last_seen_at >= v_t30d then 0
                       else -40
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
        ),
        ranked as (
            select c.*,
                   case
                       when c.is_boosted then 3
                       when c.last_seen_at >= v_t30d and cardinality(c.sh) > 0 then 2
                       when c.last_seen_at >= v_t30d then 1
                       else 0
                   end as rank_tier,
                   (cardinality(c.sh) * 20
                    + c.activity_bonus
                    + (case when c.is_prem then 10 else 0 end)
                    - least(abs(c.age - v_me.age) * 0.5, 5.0))::numeric as sc
              from cand c
             where c.dist > z.min_d and c.dist <= z.max_d
        )
        select r.tg_id, r.name, r.age, r.gender, r.city, r.intents, r.sh, r.bio, r.photo_path,
               r.sc,
               r.dist,
               z.zone_num,
               r.last_seen_at,
               r.is_prem
          from ranked r
         order by r.rank_tier desc, r.sc desc, r.last_seen_at desc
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
               (p.premium_until is not null and p.premium_until > v_now
                and p.boost_until is not null and p.boost_until > v_now) as is_boosted,
               (round(extensions.ST_Distance(p.geog, v_me.geog) / 5000.0::double precision) * 5)::int as dist,
               array(select distinct i from unnest(p.intents) as i where i = any(v_me.intents)) as sh,
               case
                   when p.last_seen_at >= v_t24h then 24
                   when p.last_seen_at >= v_t3d  then 16
                   when p.last_seen_at >= v_t7d  then 8
                   when p.last_seen_at >= v_t30d then 0
                   else -40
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
    ),
    ranked as (
        select c.*,
               case
                   when c.is_boosted then 3
                   when c.last_seen_at >= v_t30d and cardinality(c.sh) > 0 then 2
                   when c.last_seen_at >= v_t30d then 1
                   else 0
               end as rank_tier,
               (cardinality(c.sh) * 20
                + c.activity_bonus
                + (case when c.is_prem then 10 else 0 end)
                - least(abs(c.age - v_me.age) * 0.5, 5.0))::numeric as sc
          from cand c
         where c.dist > 300
    )
    select r.tg_id, r.name, r.age, r.gender, r.city, r.intents, r.sh, r.bio, r.photo_path,
           r.sc,
           r.dist,
           4::int,
           r.last_seen_at,
           r.is_prem
      from ranked r
     order by r.rank_tier desc, r.sc desc, r.last_seen_at desc
     limit v_need offset v_off;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) TO authenticated;


-- 7. Dev-утилита для тестирования буста (только SQL Editor / service_role)
CREATE OR REPLACE FUNCTION public.dev_reset_boost(
    p_me bigint,
    p_active_minutes integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_now timestamptz := now();
    v_mins integer := greatest(0, least(coalesce(p_active_minutes, 0), 180));
begin
    perform set_config('wave.allow_premium_write', '1', true);
    if v_mins > 0 then
        update public.profiles
           set boost_started_at = v_now,
               boost_until = v_now + make_interval(mins => v_mins),
               last_seen_at = v_now
         where tg_id = p_me;
    else
        update public.profiles
           set boost_started_at = NULL,
               boost_until = NULL
         where tg_id = p_me;
    end if;

    if not found then
        return jsonb_build_object('ok', false, 'error', 'profile_not_found');
    end if;

    return jsonb_build_object(
        'ok', true,
        'boost_until', case when v_mins > 0 then v_now + make_interval(mins => v_mins) else null end
    );
end;
$function$;

REVOKE ALL ON FUNCTION public.dev_reset_boost(bigint, integer) FROM PUBLIC, anon, authenticated;
