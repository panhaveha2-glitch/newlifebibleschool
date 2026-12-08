-- Additive migration for stateless serverless Telegram Bot sessions.
-- Stores per-user locale preferences and pending interactive actions (e.g. search)
-- exclusively for server-side webhook handlers using service_role.

create table if not exists public.telegram_bot_sessions (
  telegram_user_id bigint primary key,
  chat_id bigint not null,
  locale text not null default 'km' check (locale in ('en', 'km')),
  pending_action text check (pending_action is null or pending_action in ('search')),
  updated_at timestamptz not null default now()
);

create index if not exists telegram_bot_sessions_updated_at_idx
  on public.telegram_bot_sessions (updated_at);

alter table public.telegram_bot_sessions enable row level security;

revoke all on public.telegram_bot_sessions from public, anon, authenticated;
grant all on public.telegram_bot_sessions to service_role;
