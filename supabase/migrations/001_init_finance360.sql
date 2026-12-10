create extension if not exists vector;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('checking', 'savings', 'credit', 'investment', 'cash')),
  balance numeric(14, 2) not null default 0,
  currency text not null default 'USD',
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete set null,
  merchant text not null,
  category text not null default 'General',
  amount numeric(14, 2) not null,
  kind text not null check (kind in ('expense', 'income', 'transfer')),
  tx_date date not null default current_date,
  notes text,
  receipt_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount numeric(12, 2) not null,
  billing_cycle text not null check (billing_cycle in ('weekly', 'monthly', 'yearly')),
  next_billing_date date,
  category text not null default 'Subscriptions',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  target_amount numeric(14, 2) not null check (target_amount > 0),
  current_amount numeric(14, 2) not null default 0 check (current_amount >= 0),
  target_date date,
  accent_color text default '#10B981',
  created_at timestamptz not null default now()
);

create table if not exists public.financial_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null check (source_type in ('memory', 'note', 'rule', 'guide')),
  content text not null,
  embedding vector(384),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  agent_used text,
  content text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_date on public.transactions (user_id, tx_date desc);
create index if not exists idx_memories_user on public.financial_memories (user_id);
create index if not exists idx_chat_user_created on public.chat_messages (user_id, created_at asc);

alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.savings_goals enable row level security;
alter table public.financial_memories enable row level security;
alter table public.chat_messages enable row level security;

create policy "Users manage own accounts" on public.accounts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own transactions" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own subscriptions" on public.subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own savings_goals" on public.savings_goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own financial_memories" on public.financial_memories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own chat_messages" on public.chat_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.match_financial_memories(
  query_embedding vector(384),
  match_user_id uuid,
  match_count int default 5
)
returns table (
  id uuid,
  source_type text,
  content text,
  similarity float
)
language sql stable
as $$
  select
    fm.id,
    fm.source_type,
    fm.content,
    1 - (fm.embedding <=> query_embedding) as similarity
  from public.financial_memories fm
  where fm.user_id = match_user_id
    and fm.embedding is not null
  order by fm.embedding <=> query_embedding
  limit match_count;
$$;
