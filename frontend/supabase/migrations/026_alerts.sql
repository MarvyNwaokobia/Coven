-- Alerts that come from a date or a balance rather than from someone doing something: a lock opening,
-- a goal being reached, and scheduled money falling due.
alter table activity drop constraint if exists activity_type_check;
alter table activity add constraint activity_type_check
  check (type in ('payment_sent','payment_received','request_received','request_sent',
                  'request_paid','request_rejected','request_declined','split_created',
                  'split_paid','split_complete','offramp_completed','offramp_failed',
                  'circle_joined','goal_created','goal_target_reached',
                  'goal_withdrawal_requested','goal_withdrawn','payment_reminder',
                  'circle_invited','circle_accepted',
                  'savings_unlocked','savings_goal_reached','money_due'));

-- What has already been said, so nothing is said twice. Only the server touches it.
create table if not exists alerts_sent (
  key text primary key,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz default now()
);
alter table alerts_sent enable row level security;
