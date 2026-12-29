-- Plans that run by themselves wait when money is short, and pause after three missed turns.
alter table account_schedules add column if not exists misses integer not null default 0;
alter table account_schedules add column if not exists paused boolean not null default false;
-- True while the turn due at next_at could not be made.
alter table account_schedules add column if not exists short boolean not null default false;

alter table auto_saves add column if not exists misses integer not null default 0;
alter table auto_saves add column if not exists paused boolean not null default false;
-- Which turn could not be made, and which one the owner asked to skip.
alter table auto_saves add column if not exists short_turn bigint;
alter table auto_saves add column if not exists skip_turn bigint;

alter table activity drop constraint if exists activity_type_check;
alter table activity add constraint activity_type_check
  check (type in ('payment_sent','payment_received','request_received','request_sent',
                  'request_paid','request_rejected','request_declined','split_created',
                  'split_paid','split_complete','offramp_completed','offramp_failed',
                  'circle_joined','goal_created','goal_target_reached',
                  'goal_withdrawal_requested','goal_withdrawn','payment_reminder',
                  'circle_invited','circle_accepted',
                  'savings_unlocked','savings_goal_reached','money_due',
                  'auto_saved','auto_save_skipped','auto_save_ended',
                  'auto_short_soon','auto_paused'));
