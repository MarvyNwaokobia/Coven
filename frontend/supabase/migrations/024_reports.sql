-- What people report when they block someone. Kept apart from blocks, so unblocking does not erase it.
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references users(id) on delete cascade,
  reported_id uuid not null references users(id) on delete cascade,
  reason text,
  -- What the reported person had done: asked for money, or invited them to a circle.
  context text,
  created_at timestamptz default now(),
  reviewed_at timestamptz
);
alter table reports enable row level security;
create index if not exists idx_reports_reported on reports(reported_id);

-- People blocked before this table existed, so none of them is missed.
insert into reports (reporter_id, reported_id, created_at)
select b.user_id, b.blocked_id, b.created_at from blocks b
where not exists (select 1 from reports r where r.reporter_id = b.user_id and r.reported_id = b.blocked_id);
