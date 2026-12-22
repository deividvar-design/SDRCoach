-- A manager's Karen challenge: one link the team calls through, one private board with everyone's result.
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  -- In the link the team gets. Opens the call page, never the results.
  slug text not null unique,
  -- In the manager's private link. The only credential for the board.
  board_token text not null unique,
  team text not null,
  email text not null,
  domain text,
  personal_email boolean not null default false,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists challenges_ip_created_idx on public.challenges (ip, created_at desc);
create index if not exists challenges_email_created_idx on public.challenges (email, created_at desc);
-- Server only: no policies, so the browser keys can neither read nor write it.
alter table public.challenges enable row level security;
revoke all on public.challenges from anon, authenticated;

alter table public.demo_calls add column if not exists challenge_id uuid references public.challenges(id) on delete set null;
create index if not exists demo_calls_challenge_idx on public.demo_calls (challenge_id) where challenge_id is not null;
-- The first name a rep gives for their manager's board. Separate from display_name, which is the public leaderboard's.
alter table public.demo_calls add column if not exists challenge_name text;
