-- Personal and income details. Kept apart from users, which other people can look up.
create table if not exists profile_details (
  user_id uuid primary key references users(id) on delete cascade,
  full_name text,
  gender text,
  phone text,
  country text,
  job_title text,
  employer text,
  income_source text,
  salary_usdc numeric(20,6),
  salary_only boolean not null default false, -- fill automatic accounts only from payments of at least salary_usdc
  updated_at timestamptz default now()
);

-- Only the server (service role) reads or writes this.
alter table profile_details enable row level security;
