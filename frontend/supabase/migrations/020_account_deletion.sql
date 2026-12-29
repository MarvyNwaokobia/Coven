-- Deleting an account. The row in users stays as an unnamed placeholder, because other people's
-- payment records point at it; the sign-in itself is removed. So users.id can no longer be tied to
-- auth.users, or removing the sign-in would try to remove the row and everything that points at it.
alter table users drop constraint if exists users_id_fkey;
alter table users add column if not exists deleted_at timestamptz;

-- Old usernames are never handed to someone else, who would otherwise receive payments meant for
-- the person who left. Only a hash is kept.
create table if not exists retired_usernames (
  hash text primary key,
  retired_at timestamptz default now()
);
alter table retired_usernames enable row level security;
