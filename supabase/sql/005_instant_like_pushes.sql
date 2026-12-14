-- ============================================================================
-- Wave — Миграция 005: мгновенные Telegram-пуши о каждом лайке
--
-- Убирает 30-минутный кулдаун/дайджест в _push_notification() и снимает
-- cron-задачу 'wave-like-digest', чтобы каждый новый лайк сразу отправлял
-- уведомление пользователю без задержки.
--
-- Безопасна для повторного запуска (идемпотентна).
-- Запускать в Supabase Dashboard -> SQL Editor целиком.
-- ============================================================================

-- 1. Обновляем триггерную функцию: каждый лайк (как и match/ended) шлёт пуш сразу
CREATE OR REPLACE FUNCTION public._push_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
    url text;
    secret text;
    payload_data jsonb;
begin
    if new.user_id < 0 then
        return new;
    end if;

    if new.kind = 'like' then
        payload_data := coalesce(new.data, '{}'::jsonb) || jsonb_build_object('count', 1);
    else
        payload_data := coalesce(new.data, '{}'::jsonb);
    end if;

    update public.notifications
       set pushed_at = now()
     where id = new.id;

    select decrypted_secret into url    from vault.decrypted_secrets where name = 'wave_notify_url';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'wave_notify_secret';
    if url is null or secret is null then
        return new;
    end if;

    begin
        perform net.http_post(
            url := url,
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret),
            body := jsonb_build_object('user_id', new.user_id, 'kind', new.kind, 'data', payload_data)
        );
    exception when others then null;
    end;

    return new;
end
$function$;

-- 2. Закрываем старые неразосланные like-уведомления в очереди дайджеста
UPDATE public.notifications
   SET pushed_at = now()
 WHERE kind = 'like'
   AND pushed_at IS NULL;

-- 3. Снимаем cron-задачу 'wave-like-digest'
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
        IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'wave-like-digest') THEN
            PERFORM cron.unschedule('wave-like-digest');
        END IF;
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Не удалось снять cron-задачу wave-like-digest: %', SQLERRM;
END $$;
