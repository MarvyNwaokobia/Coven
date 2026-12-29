-- People someone has blocked after a request they did not trust. A blocked person cannot request
-- money from them again. Each row is also the report we can look at.
create table if not exists blocks (
  user_id uuid not null references users(id) on delete cascade,
  blocked_id uuid not null references users(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, blocked_id)
);
alter table blocks enable row level security;
