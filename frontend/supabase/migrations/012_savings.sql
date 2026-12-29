-- Personal savings held in SavingsVault. Balances are always read from the contract; these tables
-- hold only what the chain does not: the names people give their locks and targets, and a history of
-- movements for the statement. `vault` is the contract address, so a redeploy (whose position ids
-- start again) cannot collide with old rows. Run once in the Supabase SQL editor against an existing
-- database (schema.sql already reflects this for fresh installs).

create table if not exists savings_positions (
  user_id uuid references users(id) on delete cascade not null,
  vault text not null,
  position_id integer not null,
  name text not null,
  created_at timestamptz default now(),
  primary key (user_id, vault, position_id)
);

create table if not exists savings_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  vault text not null,
  position_id integer not null,
  type text not null check (type in ('open','deposit','withdraw','break')),
  amount_usdc numeric(20,6) not null, -- moved into savings, or returned to the wallet
  fee_usdc numeric(20,6) not null default 0, -- early-break penalty
  tx_hash text unique not null, -- one movement per on-chain transaction
  created_at timestamptz default now()
);

create index if not exists idx_savings_movements_user on savings_movements(user_id, created_at desc);

-- Only the server (service role) reads or writes these.
alter table savings_positions enable row level security;
alter table savings_movements enable row level security;
