-- Invoices: a priced bill sent to another person, who pays or declines it.
create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references users(id) on delete cascade,
  to_user_id uuid not null references users(id) on delete cascade,
  items jsonb not null,
  total_usdc numeric(20, 6) not null check (total_usdc > 0),
  note text,
  due_date date,
  status text not null default 'open' check (status in ('open', 'paid', 'declined', 'cancelled')),
  payment_id uuid references payments(id) on delete set null,
  decline_reason text,
  created_at timestamptz not null default now()
);
create index if not exists idx_invoices_from on invoices(from_user_id, created_at desc);
create index if not exists idx_invoices_to on invoices(to_user_id, status);
-- Only the server (service role) reads or writes these.
alter table invoices enable row level security;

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
                  'auto_short_soon','auto_paused',
                  'invoice_received','invoice_paid','invoice_declined'));
