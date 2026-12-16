create table if not exists public.category_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  monthly_limit numeric(14, 2) not null check (monthly_limit > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category)
);

create index if not exists idx_category_budgets_user on public.category_budgets (user_id);

alter table public.category_budgets enable row level security;

create policy "Users manage own category budgets"
  on public.category_budgets
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
