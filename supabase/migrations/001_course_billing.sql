-- Chess Coach: course, credits and billing.
-- Run this once in Supabase → SQL Editor → New query → Run.
-- Safe to re-run.

-- ---------- profiles (chess username), from the earlier setup ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  chess_username text,
  verified boolean default false,
  updated_at timestamptz default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read own" on public.profiles;
drop policy if exists "insert own" on public.profiles;
drop policy if exists "update own" on public.profiles;
create policy "read own"   on public.profiles for select using (auth.uid() = id);
create policy "insert own" on public.profiles for insert with check (auth.uid() = id);
create policy "update own" on public.profiles for update using (auth.uid() = id);

-- ---------- billing: credits live here, and ONLY the server can change them ----------
create table if not exists public.billing (
  user_id uuid primary key references auth.users on delete cascade,
  plan text not null default 'free',            -- 'free' | 'pro'
  credits integer not null default 50,          -- tutor messages left
  stripe_customer_id text unique,
  stripe_subscription_id text,
  status text,                                  -- Stripe subscription status
  period_end timestamptz,
  updated_at timestamptz default now()
);
alter table public.billing enable row level security;
drop policy if exists "read own billing" on public.billing;
create policy "read own billing" on public.billing for select using (auth.uid() = user_id);
-- No insert/update/delete policies: students can read their credits but never change them.

-- New sign-ups get the free credits automatically.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.billing (user_id, plan, credits) values (new.id, 'free', 50)
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Give existing accounts a billing row too.
insert into public.billing (user_id) select id from auth.users on conflict do nothing;

-- Atomically spend one credit. Returns credits left, or -1 if none were left.
create or replace function public.spend_credit(uid uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare left_now integer;
begin
  update public.billing set credits = credits - 1, updated_at = now()
   where user_id = uid and credits > 0
   returning credits into left_now;
  return coalesce(left_now, -1);
end $$;
-- Give a credit back (used when the AI call fails).
create or replace function public.refund_credit(uid uuid) returns void
language sql security definer set search_path = public as $$
  update public.billing set credits = credits + 1 where user_id = uid;
$$;
revoke all on function public.spend_credit(uuid) from public, anon, authenticated;
revoke all on function public.refund_credit(uuid) from public, anon, authenticated;

-- ---------- usage log (for rate limits and the monthly safety budget) ----------
create table if not exists public.usage (
  id bigserial primary key,
  user_id uuid references auth.users on delete cascade,
  created_at timestamptz default now(),
  model text,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(12,6)
);
create index if not exists usage_user_time on public.usage (user_id, created_at desc);
create index if not exists usage_time on public.usage (created_at desc);
alter table public.usage enable row level security;
drop policy if exists "read own usage" on public.usage;
create policy "read own usage" on public.usage for select using (auth.uid() = user_id);

-- ---------- lesson sessions (chat history + progress per unit, synced across devices) ----------
create table if not exists public.lesson_sessions (
  user_id uuid references auth.users on delete cascade,
  unit_id text not null,
  messages jsonb not null default '[]',
  levels jsonb not null default '{}',
  updated_at timestamptz default now(),
  primary key (user_id, unit_id)
);
alter table public.lesson_sessions enable row level security;
drop policy if exists "own sessions" on public.lesson_sessions;
create policy "own sessions" on public.lesson_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
