-- Cash spending people write down themselves, so their month covers more than what moved in Coven.
-- No money moves. Only the server (service role) reads or writes this; nothing is open to the public key.
create table if not exists cash_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  -- What was typed, and in which currency.
  amount numeric(20,2) not null check (amount > 0),
  currency text not null,
  -- The same in dollars at the rate when it was written down, which is what charts add up.
  amount_usdc numeric(20,6) not null check (amount_usdc > 0),
  category text,
  note text,
  spent_at timestamptz not null default now(),
  created_at timestamptz default now()
);
create index if not exists cash_expenses_user_idx on cash_expenses (user_id, spent_at);
alter table cash_expenses enable row level security;
