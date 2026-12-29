-- Scheduled money and Nearby. Only the server (service role) reads or writes these.

-- A reminder that comes round. Nothing is ever sent without the owner's PIN.
create table if not exists scheduled_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  -- Who to pay; null for a reminder about money paid some other way.
  to_username text,
  amount_usdc numeric(20,6) check (amount_usdc > 0),
  category text,
  every text not null check (every in ('week', 'month')),
  next_date date not null,
  -- The day of the month it was set for, so a short month does not move it for good.
  day_of_month integer not null check (day_of_month between 1 and 31),
  created_at timestamptz default now()
);
create index if not exists scheduled_payments_user_idx on scheduled_payments (user_id, next_date);
alter table scheduled_payments enable row level security;

-- Where someone is, held only while their Nearby screen is open.
create table if not exists nearby_presence (
  user_id uuid primary key references users(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  seen_at timestamptz not null default now()
);
alter table nearby_presence enable row level security;
