-- ============================================================================
-- Wave — Миграция 004: масштабируемый discover() на PostGIS + каскад по зонам
--
-- Что делает:
--   1. Включает PostGIS в отдельной схеме `extensions` (не засоряет `public`
--      и не конфликтует с event trigger `rls_auto_enable()`).
--   2. Добавляет колонку `profiles.geog` (geography(Point, 4326)), заполняет
--      существующие строки и вешает триггер `profiles_z_geog_sync`, который
--      срабатывает строго ПОСЛЕ `profiles_city_guard` и только при изменении
--      `city`/`lat`/`lon` (не мешает HOT-updates в `touch_last_seen()`).
--   3. Добавляет 3 целевых индекса:
--        - `idx_profiles_city_discover` (быстрый отбор зоны 0 — свой город)
--        - `idx_profiles_geog_gist`     (пространственный GiST для зон 1–3)
--        - `idx_waves_to_from`          (Index-Only Anti-Join для обратных волн)
--   4. Переписывает `public.discover()` на каскадный отбор по зонам 0 → 1 → 2 → 3 → 4
--      с ранним выходом (как только набрано `p_limit` анкет) и раздельными
--      Anti-Join по `blocks`/`waves` (без `OR` внутри `NOT EXISTS`).
--      Сигнатура, возвращаемые поля, скоринг и округление до 5 км — без изменений.
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor целиком.
-- ============================================================================

-- 1. Подключаем PostGIS в схему extensions
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

-- 2. Пространственная колонка geog на profiles + автосинхронизация
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS geog extensions.geography(Point, 4326);

UPDATE public.profiles
   SET geog = extensions.ST_SetSRID(
                  extensions.ST_MakePoint(lon::double precision, lat::double precision),
                  4326
              )::extensions.geography
 WHERE lat IS NOT NULL
   AND lon IS NOT NULL
   AND geog IS NULL;

CREATE OR REPLACE FUNCTION public._sync_profile_geog()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
begin
    if new.lat is not null and new.lon is not null then
        if tg_op = 'INSERT'
           or new.geog is null
           or new.lat is distinct from old.lat
           or new.lon is distinct from old.lon then
            new.geog := extensions.ST_SetSRID(
                extensions.ST_MakePoint(new.lon::double precision, new.lat::double precision),
                4326
            )::extensions.geography;
        end if;
    else
        new.geog := null;
    end if;
    return new;
end;
$function$;

REVOKE ALL ON FUNCTION public._sync_profile_geog() FROM PUBLIC, anon, authenticated;

-- Имя начинается на profiles_z_, чтобы в PostgreSQL триггер всегда выполнялся
-- ПОСЛЕ profiles_city_guard (который заполняет lat/lon по названию города).
-- Навешен только на INSERT и UPDATE OF city, lat, lon — не срабатывает на touch_last_seen().
DROP TRIGGER IF EXISTS profiles_z_geog_sync ON public.profiles;
CREATE TRIGGER profiles_z_geog_sync
    BEFORE INSERT OR UPDATE OF city, lat, lon
    ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public._sync_profile_geog();

-- 3. Целевые индексы для discover()
CREATE INDEX IF NOT EXISTS idx_profiles_city_discover
    ON public.profiles USING btree (city_key, gender, looking, last_seen_at DESC)
    WHERE (NOT is_hidden AND lat IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_profiles_geog_gist
    ON public.profiles USING gist (geog)
    WHERE (NOT is_hidden AND geog IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_waves_to_from
    ON public.waves USING btree (to_id, from_id);

-- 4. Оптимизированный discover() с каскадным отбором по зонам 0 → 1 → 2 → 3 → 4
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
    last_seen_at timestamp with time zone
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
    v_pass_cutoff timestamptz := now() - public.wave_pass_ttl();
    v_t24h timestamptz := now() - interval '24 hours';
    v_t3d  timestamptz := now() - interval '3 days';
    v_t7d  timestamptz := now() - interval '7 days';
    v_t30d timestamptz := now() - interval '30 days';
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

    -- ========================================================================
    -- ЗОНА 0: свой город (быстрый отбор по idx_profiles_city_discover, без гео-математики)
    -- ========================================================================
    if v_city_key is not null then
        return query
        with cand as (
            select p.tg_id, p.name, p.age, p.gender, p.city, p.intents, p.bio, p.photo_path, p.last_seen_at,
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
               (cardinality(c.sh) * 10 + c.activity_bonus - abs(c.age - v_me.age) * 0.5)::numeric as sc,
               0::int,
               0::int,
               c.last_seen_at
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

    -- ========================================================================
    -- ЗОНЫ 1–3: радиусы 60 / 150 / 300 км через PostGIS GiST (ST_DWithin)
    -- ========================================================================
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
               (cardinality(c.sh) * 10 + c.activity_bonus - abs(c.age - v_me.age) * 0.5)::numeric as sc,
               c.dist,
               z.zone_num,
               c.last_seen_at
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

    -- ========================================================================
    -- ЗОНА 4: > 300 км (добирается только если в радиусе 300 км анкет не хватило)
    -- ========================================================================
    return query
    with cand as (
        select p.tg_id, p.name, p.age, p.gender, p.city, p.intents, p.bio, p.photo_path, p.last_seen_at,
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
           (cardinality(c.sh) * 10 + c.activity_bonus - abs(c.age - v_me.age) * 0.5)::numeric as sc,
           c.dist,
           4::int,
           c.last_seen_at
      from cand c
     where c.dist > 300
     order by sc desc, c.last_seen_at desc
     limit v_need offset v_off;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.discover(text, boolean, integer, integer, integer, integer, boolean) TO authenticated;
