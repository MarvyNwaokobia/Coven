-- Auto-save: what each person asked for and how many turns are left. The limit itself is enforced by
-- the savings contract; this is only what Coven's server reads to know when to move money.
create table if not exists auto_saves (
  user_id uuid not null references users (id) on delete cascade,
  vault text not null,
  position_id integer not null,
  amount_usdc numeric(20, 6) not null check (amount_usdc > 0),
  period_seconds integer not null check (period_seconds >= 3600),
  turns_left integer not null check (turns_left >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, vault, position_id)
);
alter table auto_saves enable row level security;

alter table activity drop constraint if exists activity_type_check;
alter table activity add constraint activity_type_check
  check (type in ('payment_sent','payment_received','request_received','request_sent',
                  'request_paid','request_rejected','request_declined','split_created',
                  'split_paid','split_complete','offramp_completed','offramp_failed',
                  'circle_joined','goal_created','goal_target_reached',
                  'goal_withdrawal_requested','goal_withdrawn','payment_reminder',
                  'circle_invited','circle_accepted',
                  'savings_unlocked','savings_goal_reached','money_due',
                  'auto_saved','auto_save_skipped','auto_save_ended'));
