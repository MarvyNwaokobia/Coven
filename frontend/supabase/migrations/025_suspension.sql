-- A suspended account cannot ask others for money or invite them. It can still sign in and move
-- its own money. Only the server writes this column: users have no update policy.
alter table users add column if not exists suspended_at timestamptz;
