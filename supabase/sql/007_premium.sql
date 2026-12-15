-- ============================================================================
-- Wave — Миграция 007: Wave Premium (5 слотов, приоритет в ленте, невидимка,
-- серверная защита Undo / сброса пропусков, бейдж is_premium, база под оплату)
--
-- Что добавляет:
--   1. Колонки `premium_until` и `is_incognito` в `public.profiles` + защитный
--      триггер `profiles_premium_guard` (клиент не может подменить `premium_until`
--      или включить `is_incognito` без активного Premium).
--   2. Таблицу `public.premium_orders` (идемпотентную по `provider_charge_id`) и
--      серверную функцию `grant_premium(...)` + dev-утилиту `dev_set_premium(...)`.
--   3. Хелперы `_is_premium(bigint)` и `wave_max_slots(bigint)` (5 для Premium, 3 для Free).
--   4. Обновлённые RPC: `wave_status()`, `send_wave()`, `respond_wave()`,
--      `discover()` (приоритет +12, скрытие инкогнито, поле `is_premium`),
--      `my_incoming()` / `my_matches()` (поле `is_premium`),
--      `unpass_profile()` / `reset_my_passes()` (только для Premium),
--      `set_incognito(bool)`, `_can_view_avatar()`, `track_profile_views()`,
--      `delete_my_account()`.
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor в чистой вкладке целиком.
-- ============================================================================

-- 1. Колонки подписки и невидимки на profiles
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS premium_until timestamptz,
    ADD COLUMN IF NOT EXISTS is_incognito boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_premium_until
    ON public.profiles USING btree (premium_until DESC)
    WHERE (premium_until IS NOT NULL);


-- 2. Защитный триггер: запрещаем клиенту напрямую менять premium_until
--    или включать is_incognito без активной подписки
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
        else
            NEW.premium_until := OLD.premium_until;
        end if;
    end if;

    if NEW.is_incognito and (NEW.premium_until is null or NEW.premium_until <= now()) then
        NEW.is_incognito := false;
    end if;

    return NEW;
end;
$function$;

REVOKE ALL ON FUNCTION public._profile_premium_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_premium_guard ON public.profiles;
CREATE TRIGGER profiles_premium_guard
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public._profile_premium_guard();


-- 3. Таблица заказов / выдач Premium (готовая основа под Telegram Stars / эквайринг / промо)
CREATE TABLE IF NOT EXISTS public.premium_orders (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tg_id              bigint      NOT NULL REFERENCES public.profiles(tg_id) ON DELETE CASCADE,
    plan               text        NOT NULL,
    days               integer     NOT NULL CHECK (days > 0 AND days <= 3650),
    source             text        NOT NULL,
    provider_charge_id text        UNIQUE,
    amount             integer,
    currency           text,
    status             text        NOT NULL DEFAULT 'paid',
    starts_at          timestamptz NOT NULL,
    ends_at            timestamptz NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.premium_orders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.premium_orders FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_premium_orders_tg_id
    ON public.premium_orders USING btree (tg_id, created_at DESC);


-- 4. Хелперы: статус Premium и динамический лимит слотов (5 для Premium, 3 для остальных)
CREATE OR REPLACE FUNCTION public._is_premium(p_user bigint)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    select coalesce(
        (select p.premium_until is not null and p.premium_until > now()
           from public.profiles p
          where p.tg_id = p_user),
        false
    );
$function$;

REVOKE ALL ON FUNCTION public._is_premium(bigint) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.wave_max_slots()
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$ select 3 $function$;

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


-- 5. Серверная выдача/продление Premium (для будущих вебхуков оплаты и админки)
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


-- 6. Dev-утилита для быстрого тестирования Premium из SQL Editor
--    dev_set_premium(1117178124, 30) -> выдать на 30 дней
--    dev_set_premium(1117178124, 0)  -> отключить Premium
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
           updated_at = now()
     where tg_id = p_me;
    return v_until;
end;
$function$;

REVOKE ALL ON FUNCTION public.dev_set_premium(bigint, integer) FROM PUBLIC, anon, authenticated;


-- 7. Переключатель режима «Невидимка» (только для активного Premium)
CREATE OR REPLACE FUNCTION public.set_incognito(p_on boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_on boolean := coalesce(p_on, false);
begin
    if me is null then
        return jsonb_build_object('ok', false, 'error', 'unauthorized', 'is_incognito', false);
    end if;

    if v_on and not public._is_premium(me) then
        return jsonb_build_object('ok', false, 'error', 'premium_required', 'is_incognito', false);
    end if;

    update public.profiles
       set is_incognito = v_on,
           updated_at = now()
     where tg_id = me;

    return jsonb_build_object('ok', true, 'is_incognito', v_on);
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.set_incognito(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_incognito(boolean) TO authenticated;


-- 8. Обновлённый wave_status(): динамический max (5 / 3) + статус подписки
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
begin
    if me is not null then
        select p.premium_until, coalesce(p.is_incognito, false)
          into v_until, v_incog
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


-- 9. send_wave() и respond_wave() с индивидуальным лимитом слотов (3 или 5)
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
        return jsonb_build_object('result', 'sent');
    end if;

    if public._active_count(me) >= public.wave_max_slots(me) then
        insert into public.waves (from_id, to_id, message) values (me, p_to, msg);
        perform public._notify(p_to, 'like');
        return jsonb_build_object('result', 'liked_no_slot');
    end if;
    if public._active_count(p_to) >= public.wave_max_slots(p_to) then
        insert into public.waves (from_id, to_id, message) values (me, p_to, msg);
        perform public._notify(p_to, 'like');
        return jsonb_build_object('result', 'liked_target_full');
    end if;

    update public.waves set status = 'matched', resolved_at = now() where id = rev_id;
    insert into public.waves (from_id, to_id, message, status, resolved_at) values (me, p_to, msg, 'matched', now());
    perform public._notify(p_to, 'match', jsonb_build_object('name', (select name from public.profiles where tg_id = me)));
    return jsonb_build_object('result', 'matched');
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
        return jsonb_build_object('result', 'declined');
    end if;

    if public._active_count(me)        >= public.wave_max_slots(me)        then return jsonb_build_object('result', 'no_slots');    end if;
    if public._active_count(w.from_id) >= public.wave_max_slots(w.from_id) then return jsonb_build_object('result', 'target_full'); end if;

    update public.waves set status = 'matched', resolved_at = now()
     where status = 'pending'
       and ((from_id = w.from_id and to_id = me) or (from_id = me and to_id = w.from_id));
    perform public._notify(w.from_id, 'match', jsonb_build_object('name', (select name from public.profiles where tg_id = me)));
    return jsonb_build_object('result', 'matched');
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.respond_wave(bigint, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_wave(bigint, boolean) TO authenticated;


-- 10. Откат анкеты (unpass_profile) и сброс всех пропусков (reset_my_passes) — только для Premium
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

    if not public._is_premium(me) then
        return false;
    end if;

    delete from public.passes
     where user_id = me
       and target_id = p_target;
    get diagnostics n = row_count;
    return n > 0;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.unpass_profile(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unpass_profile(bigint) TO authenticated;


CREATE OR REPLACE FUNCTION public.reset_my_passes()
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

    if not public._is_premium(me) then
        raise exception 'premium_required' using errcode = '42501';
    end if;

    delete from public.passes where user_id = me;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.reset_my_passes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_my_passes() TO authenticated;


-- 11. Storage RLS _can_view_avatar(): фото анкеты в режиме невидимки видны только владельцу,
--     входящим лайкам от неё и активным мэтчам
CREATE OR REPLACE FUNCTION public._can_view_avatar(p_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    select case
        when public._me() is null or p_path is null or btrim(p_path) = '' then false
        when split_part(p_path, '/', 1) = public._me()::text then true
        else exists (
            select 1
              from public.profiles p
             where p.photo_path = p_path
               and not exists (
                   select 1
                     from public.blocks b
                    where (b.user_id = public._me() and b.target_id = p.tg_id)
                       or (b.user_id = p.tg_id and b.target_id = public._me())
               )
               and (
                   (not p.is_hidden and not (p.is_incognito and p.premium_until is not null and p.premium_until > now()))
                   or exists (
                       select 1
                         from public.waves w
                        where (w.status = 'matched' and public._me() in (w.from_id, w.to_id) and p.tg_id in (w.from_id, w.to_id))
                           or (w.status = 'pending' and w.from_id = p.tg_id and w.to_id = public._me())
                   )
               )
        )
    end;
$function$;

REVOKE EXECUTE ON FUNCTION public._can_view_avatar(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._can_view_avatar(text) TO authenticated;


-- 12. track_profile_views(): просмотры от пользователя в режиме невидимки не записываются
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
begin
    if me is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
        return;
    end if;

    select (p.is_incognito and p.premium_until is not null and p.premium_until > now())
      into v_incognito
      from public.profiles p
     where p.tg_id = me;

    if not found or coalesce(v_incognito, false) then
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


-- 13. discover(): добавляем is_premium, приоритет (+12 к score) и скрытие активных невидимок
DROP FUNCTION IF EXISTS public.discover(text, boolean, integer, integer, integer, integer, boolean);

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

    -- ЗОНЫ 1–3: радиусы 60 / 150 / 300 км через PostGIS GiST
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


-- 14. my_incoming() и my_matches(): добавляем is_premium для аккуратного бейджа на анкетах
DROP FUNCTION IF EXISTS public.my_incoming();

CREATE OR REPLACE FUNCTION public.my_incoming()
RETURNS TABLE(
    wave_id bigint,
    id bigint,
    name text,
    age integer,
    city text,
    intents text[],
    shared text[],
    bio text,
    photo_path text,
    message text,
    created_at timestamp with time zone,
    is_premium boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    select w.id, p.tg_id, p.name, p.age, p.city, p.intents, s.shared, p.bio, p.photo_path, w.message, w.created_at,
           (p.premium_until is not null and p.premium_until > now()) as is_premium
      from public.waves w
      join public.profiles p  on p.tg_id  = w.from_id
      join public.profiles me on me.tg_id = public._me()
      cross join lateral (
          select array(select i from unnest(p.intents) i intersect select i from unnest(me.intents) i) as shared
      ) s
     where w.to_id = me.tg_id
       and w.status = 'pending'
       and not exists (select 1 from public.blocks bl
                        where (bl.user_id = me.tg_id and bl.target_id = p.tg_id)
                           or (bl.user_id = p.tg_id and bl.target_id = me.tg_id))
     order by (p.premium_until is not null and p.premium_until > now()) desc, w.created_at;
$function$;

REVOKE EXECUTE ON FUNCTION public.my_incoming() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_incoming() TO authenticated;


DROP FUNCTION IF EXISTS public.my_matches();

CREATE OR REPLACE FUNCTION public.my_matches()
RETURNS TABLE(
    id bigint,
    name text,
    age integer,
    city text,
    photo_path text,
    tg_username text,
    matched_at timestamp with time zone,
    is_premium boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    select p.tg_id, p.name, p.age, p.city, p.photo_path, p.tg_username, m.matched_at,
           (p.premium_until is not null and p.premium_until > now()) as is_premium
      from (select case when w.from_id = public._me() then w.to_id else w.from_id end as other,
                   max(w.resolved_at) as matched_at
              from public.waves w
             where w.status = 'matched' and public._me() in (w.from_id, w.to_id)
             group by 1) m
      join public.profiles p on p.tg_id = m.other
     order by m.matched_at desc;
$function$;

REVOKE EXECUTE ON FUNCTION public.my_matches() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_matches() TO authenticated;


-- 15. delete_my_account(): явно подчищаем и premium_orders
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

    delete from public.premium_orders where tg_id = me;
    delete from public.browser_sessions where tg_id = me;
    delete from public.browser_auth_challenges where tg_id = me;
    delete from public.notifications where user_id = me;
    delete from public.profile_views where viewer_id = me or target_id = me;
    delete from public.passes where user_id = me or target_id = me;
    delete from public.blocks where user_id = me or target_id = me;
    delete from public.waves where from_id = me or to_id = me;
    delete from public.profiles where tg_id = me;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
