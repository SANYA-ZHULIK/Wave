-- ============================================================================
-- Wave — Миграция 006: «Пульс анкеты» (просмотры, интерес к фото/био, инсайты)
--
-- Что добавляет:
--   1. Таблицу `public.profile_views` с PK `(viewer_id, target_id, view_day)`:
--      1 зритель = максимум 1 просмотр в сутки (защита от накрутки), плюс флаги
--      `lingered` (задержался > 7.5с / раскрыл «О себе») и `opened_photo`.
--      RLS включён, прямого доступа нет — только через SECURITY DEFINER RPC.
--   2. Обновляет `wave_cleanup()` (удаляет просмотры старше 14 дней) и
--      `delete_my_account()` (подчищает `profile_views` пользователя).
--   3. RPC `track_profile_views(p_items jsonb)` — пакетная запись до 30 просмотров
--      за 1 запрос с мерджем флагов (`OR`).
--   4. RPC `my_profile_pulse()` — возвращает статистику за 7 дней + динамику к
--      прошлой неделе, цепляющий интерес и топ-% в городе (при достаточной базе).
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor целиком.
-- ============================================================================

-- 1. Таблица просмотров анкет (хранится 14 дней для сравнения «7д vs прошлые 7д»)
CREATE TABLE IF NOT EXISTS public.profile_views (
    viewer_id    bigint      NOT NULL REFERENCES public.profiles(tg_id) ON DELETE CASCADE,
    target_id    bigint      NOT NULL REFERENCES public.profiles(tg_id) ON DELETE CASCADE,
    view_day     date        NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
    lingered     boolean     NOT NULL DEFAULT false,
    opened_photo boolean     NOT NULL DEFAULT false,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (viewer_id, target_id, view_day),
    CHECK (viewer_id <> target_id)
);

ALTER TABLE public.profile_views ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profile_views FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_profile_views_target_day
    ON public.profile_views USING btree (target_id, view_day DESC);

CREATE INDEX IF NOT EXISTS idx_profile_views_day
    ON public.profile_views USING btree (view_day);


-- 2. Расширяем wave_cleanup(): удаляем profile_views старше 14 дней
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
    v int;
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

    delete from public.profile_views
     where view_day < (now() AT TIME ZONE 'utc')::date - 14;
    get diagnostics v = row_count;

    return jsonb_build_object(
        'passes_deleted', p,
        'notifications_deleted', n,
        'challenges_deleted', c,
        'sessions_deleted', s,
        'views_deleted', v
    );
end;
$function$;

REVOKE ALL ON FUNCTION public.wave_cleanup() FROM PUBLIC, anon, authenticated;


-- 3. Расширяем delete_my_account(): явно чистим profile_views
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
    delete from public.profile_views where viewer_id = me or target_id = me;
    delete from public.passes where user_id = me or target_id = me;
    delete from public.blocks where user_id = me or target_id = me;
    delete from public.waves where from_id = me or to_id = me;
    delete from public.profiles where tg_id = me;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;


-- 4. Пакетная запись просмотров (до 30 анкет за 1 запрос)
CREATE OR REPLACE FUNCTION public.track_profile_views(p_items jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_day date := (now() AT TIME ZONE 'utc')::date;
begin
    if me is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
        return;
    end if;

    if not exists (select 1 from public.profiles where tg_id = me) then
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


-- 5. Личный «Пульс анкеты» текущего пользователя (за 7 дней + график + динамика + инсайты)
CREATE OR REPLACE FUNCTION public.my_profile_pulse()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_today date := (now() AT TIME ZONE 'utc')::date;
    v_my_city text;
    v_my_intents text[];
    v_views_today int := 0;
    v_views_7d int := 0;
    v_views_prev_7d int := 0;
    v_lingered_7d int := 0;
    v_photo_opens_7d int := 0;
    v_likes_7d int := 0;
    v_likes_prev_7d int := 0;
    v_matches_7d int := 0;
    v_viewer_age_cnt int := 0;
    v_viewer_age_min int := null;
    v_viewer_age_max int := null;
    v_top_intent text := null;
    v_daily jsonb := '[]'::jsonb;
    v_city_total int := 0;
    v_city_better int := 0;
    v_my_score int := 0;
    v_pct int := null;
begin
    if me is null then
        return null;
    end if;

    select coalesce(p.city_key, public._city_key(p.city)),
           coalesce(p.intents, array[]::text[])
      into v_my_city, v_my_intents
      from public.profiles p
     where p.tg_id = me;

    if not found then
        return null;
    end if;

    -- Просмотры (сегодня, 7д, прошлые 7д), удержание и открытия фото
    select
        count(*) filter (where pv.view_day = v_today)::int,
        count(*) filter (where pv.view_day >= v_today - 6)::int,
        count(*) filter (where pv.view_day >= v_today - 13 and pv.view_day < v_today - 6)::int,
        count(*) filter (where pv.view_day >= v_today - 6 and (pv.lingered or pv.opened_photo))::int,
        count(*) filter (where pv.view_day >= v_today - 6 and pv.opened_photo)::int
      into v_views_today, v_views_7d, v_views_prev_7d, v_lingered_7d, v_photo_opens_7d
      from public.profile_views pv
     where pv.target_id = me
       and pv.view_day >= v_today - 13;

    -- Распределение просмотров по дням за последние 7 дней (для мини-графика)
    with days as (
        select generate_series(v_today - 6, v_today, interval '1 day')::date as d
    ),
    agg as (
        select pv.view_day as d,
               count(*)::int as views,
               count(*) filter (where pv.lingered or pv.opened_photo)::int as lingered
          from public.profile_views pv
         where pv.target_id = me
           and pv.view_day >= v_today - 6
         group by pv.view_day
    )
    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'day', to_char(days.d, 'YYYY-MM-DD'),
                'dow', extract(isodow from days.d)::int,
                'views', coalesce(agg.views, 0),
                'lingered', coalesce(agg.lingered, 0)
            )
            order by days.d
        ),
        '[]'::jsonb
    )
      into v_daily
      from days
      left join agg on agg.d = days.d;

    -- Возрастной диапазон зрителей за 7 дней (25–75 перцентиль, от 3 уникальных зрителей)
    if v_views_7d >= 3 then
        with viewers as (
            select distinct pv.viewer_id, p.age
              from public.profile_views pv
              join public.profiles p on p.tg_id = pv.viewer_id
             where pv.target_id = me
               and pv.view_day >= v_today - 6
               and p.age is not null
        )
        select
            count(*)::int,
            (percentile_disc(0.25) within group (order by age))::int,
            (percentile_disc(0.75) within group (order by age))::int
          into v_viewer_age_cnt, v_viewer_age_min, v_viewer_age_max
          from viewers;

        if coalesce(v_viewer_age_cnt, 0) < 3 then
            v_viewer_age_min := null;
            v_viewer_age_max := null;
        end if;
    end if;

    -- Входящие волны и взаимные мэтчи за текущие и прошлые 7 дней (без заблокированных)
    select
        count(*) filter (where w.created_at >= now() - interval '7 days')::int,
        count(*) filter (where w.created_at >= now() - interval '14 days'
                           and w.created_at < now() - interval '7 days')::int,
        count(*) filter (where w.status = 'matched'
                           and coalesce(w.resolved_at, w.created_at) >= now() - interval '7 days')::int
      into v_likes_7d, v_likes_prev_7d, v_matches_7d
      from public.waves w
     where w.to_id = me
       and w.created_at >= now() - interval '14 days'
       and not exists (select 1 from public.blocks b where b.user_id = me and b.target_id = w.from_id)
       and not exists (select 1 from public.blocks b where b.user_id = w.from_id and b.target_id = me);

    -- Самый «цепляющий» общий интерес (по лайкнувшим за 30д + задержавшимся за 7д)
    if cardinality(v_my_intents) > 0 then
        with fans as (
            select w.from_id as uid, 3 as weight
              from public.waves w
             where w.to_id = me
               and w.created_at >= now() - interval '30 days'
            union all
            select pv.viewer_id as uid, 1 as weight
              from public.profile_views pv
             where pv.target_id = me
               and pv.view_day >= v_today - 6
               and (pv.lingered or pv.opened_photo)
        )
        select i
          into v_top_intent
          from fans f
          join public.profiles p on p.tg_id = f.uid
          cross join lateral unnest(p.intents) as i
         where i = any(v_my_intents)
         group by i
         order by sum(f.weight) desc, count(*) desc
         limit 1;
    end if;

    -- Топ-% по вниманию в своём городе (показываем только при >= 10 анкетах в городе и в верхней половине)
    v_my_score := v_views_7d + v_lingered_7d * 2 + v_likes_7d * 5;
    if v_my_city is not null and (v_views_7d >= 3 or v_likes_7d >= 1) then
        select count(*)::int
          into v_city_total
          from public.profiles p
         where p.city_key = v_my_city
           and not p.is_hidden;

        if v_city_total >= 10 then
            with city_profiles as (
                select p.tg_id
                  from public.profiles p
                 where p.city_key = v_my_city
                   and not p.is_hidden
            ),
            city_views as (
                select pv.target_id as tg_id,
                       (count(*) + count(*) filter (where pv.lingered or pv.opened_photo) * 2)::int as sc
                  from public.profile_views pv
                  join city_profiles cp on cp.tg_id = pv.target_id
                 where pv.view_day >= v_today - 6
                 group by pv.target_id
            ),
            city_likes as (
                select w.to_id as tg_id, count(*)::int as cnt
                  from public.waves w
                  join city_profiles cp on cp.tg_id = w.to_id
                 where w.created_at >= now() - interval '7 days'
                 group by w.to_id
            ),
            city_scores as (
                select cp.tg_id,
                       coalesce(v.sc, 0) + coalesce(l.cnt, 0) * 5 as sc
                  from city_profiles cp
                  left join city_views v on v.tg_id = cp.tg_id
                  left join city_likes l on l.tg_id = cp.tg_id
            )
            select count(*)::int
              into v_city_better
              from city_scores cs
             where cs.sc > v_my_score;

            v_pct := greatest(5, least(50, (ceil(((v_city_better + 1)::numeric / v_city_total::numeric) * 20) * 5)::int));
            if ((v_city_better + 1)::numeric / v_city_total::numeric) > 0.50 then
                v_pct := null;
            end if;
        end if;
    end if;

    return jsonb_build_object(
        'views_today', v_views_today,
        'views_7d', v_views_7d,
        'views_prev_7d', v_views_prev_7d,
        'lingered_7d', v_lingered_7d,
        'photo_opens_7d', v_photo_opens_7d,
        'likes_7d', v_likes_7d,
        'likes_prev_7d', v_likes_prev_7d,
        'matches_7d', v_matches_7d,
        'viewer_age_min', v_viewer_age_min,
        'viewer_age_max', v_viewer_age_max,
        'top_intent', v_top_intent,
        'city_percentile', v_pct,
        'daily_views', v_daily
    );
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.my_profile_pulse() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_profile_pulse() TO authenticated;
