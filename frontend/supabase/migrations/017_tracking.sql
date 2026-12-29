-- Tracking: what payments were for, monthly limits, and business profiles.
-- Only the server (service role) reads or writes these; nothing is open to the public key.

-- What the payer said a payment was for. `ref` is the id of the payment or cash out.
create table if not exists payment_categories (
  user_id uuid not null references users(id) on delete cascade,
  ref text not null,
  category text not null,
  -- Who was paid, so the next payment to them can suggest the same.
  to_user_id uuid references users(id) on delete cascade,
  updated_at timestamptz default now(),
  primary key (user_id, ref)
);
create index if not exists payment_categories_to_idx on payment_categories (to_user_id, category);
alter table payment_categories enable row level security;

-- A monthly limit per category. It warns; it never blocks a payment.
create table if not exists budgets (
  user_id uuid not null references users(id) on delete cascade,
  category text not null,
  limit_usdc numeric(20,6) not null check (limit_usdc > 0),
  updated_at timestamptz default now(),
  primary key (user_id, category)
);
alter table budgets enable row level security;

-- Room added to one category for one month ('2026-12').
create table if not exists budget_extras (
  user_id uuid not null references users(id) on delete cascade,
  category text not null,
  month text not null,
  amount_usdc numeric(20,6) not null check (amount_usdc > 0),
  updated_at timestamptz default now(),
  primary key (user_id, category, month)
);
alter table budget_extras enable row level security;

-- People who sell something. With no category, what their customers choose decides the suggestion.
create table if not exists business_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  business_name text not null,
  category text,
  updated_at timestamptz default now()
);
alter table business_profiles enable row level security;
