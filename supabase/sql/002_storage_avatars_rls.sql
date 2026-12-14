-- ============================================================================
-- Wave — Миграция 002: строгий контроль доступа на чтение аватарок (Storage)
--
-- Ограничивает SELECT/sign в приватном bucket 'avatars' так, чтобы пользователь
-- мог получать signed URL только для:
--   1. Своей папки {tg_id}/...
--   2. Актуального photo_path открытой анкеты (без двусторонней блокировки)
--   3. Актуального photo_path анкеты из входящего лайка или активного мэтча
--      (даже если собеседник позже скрыл анкету, но без блокировки)
--
-- Запускать ПОСЛЕ 001_security_and_cleanup.sql в Supabase Dashboard -> SQL Editor.
-- ============================================================================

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
                   not p.is_hidden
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

-- Заменяем старые SELECT-политики bucket 'avatars' на строгую проверку _can_view_avatar(name)
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT policyname
          FROM pg_policies
         WHERE schemaname = 'storage'
           AND tablename = 'objects'
           AND cmd = 'SELECT'
           AND (
               coalesce(qual, '') ILIKE '%avatars%'
               OR policyname ILIKE '%avatar%'
           )
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
    END LOOP;

    CREATE POLICY "avatars_select_visible"
        ON storage.objects
        FOR SELECT
        TO authenticated
        USING (
            bucket_id = 'avatars'
            AND public._can_view_avatar(name)
        );
END $$;
