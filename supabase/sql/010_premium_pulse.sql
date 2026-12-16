-- ============================================================================
-- Wave — Миграция 010: Статистика за неделю («Пульс анкеты») только в Wave Premium
--
-- Что делает:
--   Обновляет `public.my_profile_pulse()`:
--     • Для бесплатных аккаунтов возвращает `locked: true` и только общие
--       счётчики просмотров (`views_7d`, `views_today`, `views_prev_7d`) для
--       тизера под блюром в профиле — без детальной аналитики, графика,
--       возраста зрителей и «цепляющего» интереса.
--     • Для активных подписчиков Wave Premium возвращает полную аналитику
--       (`locked: false`).
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor в чистой вкладке целиком.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.my_profile_pulse()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    me bigint := public._me();
    v_today date := (now() AT TIME ZONE 'utc')::date;
    v_is_prem boolean := false;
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

    select (p.premium_until is not null and p.premium_until > now()),
           coalesce(p.city_key, public._city_key(p.city)),
           coalesce(p.intents, array[]::text[])
      into v_is_prem, v_my_city, v_my_intents
      from public.profiles p
     where p.tg_id = me;

    if not found then
        return null;
    end if;

    -- Для бесплатных аккаунтов отдаём только тизер просмотров и locked = true
    if not coalesce(v_is_prem, false) then
        select
            count(*) filter (where pv.view_day = v_today)::int,
            count(*) filter (where pv.view_day >= v_today - 6)::int,
            count(*) filter (where pv.view_day >= v_today - 13 and pv.view_day < v_today - 6)::int
          into v_views_today, v_views_7d, v_views_prev_7d
          from public.profile_views pv
         where pv.target_id = me
           and pv.view_day >= v_today - 13;

        return jsonb_build_object(
            'locked', true,
            'views_today', v_views_today,
            'views_7d', v_views_7d,
            'views_prev_7d', v_views_prev_7d,
            'lingered_7d', 0,
            'photo_opens_7d', 0,
            'likes_7d', 0,
            'likes_prev_7d', 0,
            'matches_7d', 0,
            'viewer_age_min', null,
            'viewer_age_max', null,
            'top_intent', null,
            'city_percentile', null,
            'daily_views', '[]'::jsonb
        );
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

    -- Распределение просмотров по дням за последние 7 дней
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
        'locked', false,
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
