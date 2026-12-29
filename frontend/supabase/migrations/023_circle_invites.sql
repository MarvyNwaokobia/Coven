-- Nobody is put in a circle without saying yes. An invitation waits here until accepted or declined.
create table if not exists circle_invites (
  circle_id uuid not null references circles(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  invited_by uuid not null references users(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (circle_id, user_id)
);
alter table circle_invites enable row level security;

alter table activity drop constraint if exists activity_type_check;
alter table activity add constraint activity_type_check
  check (type in ('payment_sent','payment_received','request_received','request_sent',
                  'request_paid','request_rejected','request_declined','split_created',
                  'split_paid','split_complete','offramp_completed','offramp_failed',
                  'circle_joined','goal_created','goal_target_reached',
                  'goal_withdrawal_requested','goal_withdrawn','payment_reminder',
                  'circle_invited','circle_accepted'));
