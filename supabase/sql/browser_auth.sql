-- Таблицы для авторизации в обычном браузере через Telegram-бота @DatingWave_bot
-- Запустите этот SQL в Supabase -> SQL Editor один раз.

create table if not exists public.browser_auth_challenges (
    code text primary key,
    status text not null default 'pending' check (status in ('pending', 'confirmed', 'consumed', 'cancelled')),
    tg_id bigint,
    tg_username text,
    tg_first_name text,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    confirmed_at timestamptz
);

create index if not exists idx_browser_auth_challenges_expires
    on public.browser_auth_challenges (expires_at);

create table if not exists public.browser_sessions (
    id uuid primary key default gen_random_uuid(),
    token_hash text not null unique,
    tg_id bigint not null,
    tg_username text,
    tg_first_name text,
    created_at timestamptz not null default now(),
    last_used_at timestamptz not null default now(),
    expires_at timestamptz not null
);

create index if not exists idx_browser_sessions_tg_id
    on public.browser_sessions (tg_id);

create index if not exists idx_browser_sessions_expires
    on public.browser_sessions (expires_at);

-- Доступ только через service_role (Edge Functions), без публичных политик для anon/authenticated
alter table public.browser_auth_challenges enable row level security;
alter table public.browser_sessions enable row level security;

revoke all on table public.browser_auth_challenges from anon, authenticated;
revoke all on table public.browser_sessions from anon, authenticated;
grant all on table public.browser_auth_challenges to service_role;
grant all on table public.browser_sessions to service_role;

notify pgrst, 'reload schema';
