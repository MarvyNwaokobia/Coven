-- Accounts: named pots (Flex, Emergency, Family...) that split up the money already in a user's
-- wallet. They are bookkeeping only, nothing moves on-chain. An account's balance is the sum of
-- its entries.
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  name text not null,
  auto_type text not null default 'none' check (auto_type in ('none','percent','fixed')),
  auto_value numeric(20,6) not null default 0, -- percent of incoming money, or USDC per payment in
  auto_since timestamptz, -- the automatic rule only applies to money that arrives after this
  created_at timestamptz default now(),
  unique (user_id, name)
);

create table if not exists account_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  account_id uuid references accounts(id) on delete cascade not null,
  amount_usdc numeric(20,6) not null, -- positive adds to the account, negative takes out
  type text not null check (type in ('add','auto','take','move','spend')),
  payment_id uuid references payments(id), -- the money in (auto) or out (spend) behind this entry
  created_at timestamptz default now(),
  unique (account_id, payment_id, type) -- one payment fills an account once
);

-- A payment can be spent from one account only.
create unique index if not exists idx_account_entries_spend on account_entries(payment_id) where type = 'spend';
create index if not exists idx_account_entries_user on account_entries(user_id, created_at desc);

-- Only the server (service role) reads or writes these.
alter table accounts enable row level security;
alter table account_entries enable row level security;
