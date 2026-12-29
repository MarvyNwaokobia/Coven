-- Auto-add: move a set amount into an account on a schedule, from Main or another account. This is
-- bookkeeping over one wallet, like the accounts themselves: nothing moves on-chain.
create table if not exists account_schedules (
  account_id uuid primary key references accounts(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  -- Null is Main.
  from_account_id uuid references accounts(id) on delete cascade,
  amount_usdc numeric(20, 6) not null check (amount_usdc > 0),
  every text not null check (every in ('day', 'week', 'month', '3m')),
  next_at timestamptz not null default now(),
  -- Null runs until it is stopped.
  times_left integer check (times_left > 0)
);
create index if not exists idx_account_schedules_next on account_schedules(next_at);
alter table account_schedules enable row level security;
