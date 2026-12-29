-- PayCircle schema — run in the Supabase SQL editor (or via supabase db push).
-- Users table id matches auth.users id (Supabase Auth).

-- Users
create table if not exists users (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text,
  phone text unique,
  email text unique,
  avatar_url text,
  circle_wallet_id text unique,
  wallet_address text unique,
  bio text,
  total_sent numeric(20,6) default 0,
  total_received numeric(20,6) default 0,
  referred_by uuid references users(id), -- who invited this user; set once, see /api/referrals/claim
  constraint users_not_self_referred check (referred_by is distinct from id),
  created_at timestamptz default now()
);

-- Friends (bidirectional friendship)
create table if not exists friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) not null,
  friend_id uuid references users(id) not null,
  created_at timestamptz default now(),
  unique(user_id, friend_id)
);

-- Circles (groups)
create table if not exists circles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text default '👥',
  creator_id uuid references users(id) not null,
  created_at timestamptz default now()
);

-- Circle members
create table if not exists circle_members (
  circle_id uuid references circles(id) not null,
  user_id uuid references users(id) not null,
  joined_at timestamptz default now(),
  primary key (circle_id, user_id)
);

-- Payments (all P2P transfers)
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid references users(id), -- null = external deposit (not sent via PayCircle)
  to_user_id uuid references users(id) not null,
  amount_usdc numeric(20,6) not null,
  fee_usdc numeric(20,6) default 0,
  note text,
  source_chain text default 'ARC',
  tx_hash text unique, -- one on-chain transaction is recorded once; NULLs stay allowed
  cctp_nonce bigint,
  status text default 'completed'
    check (status in ('pending','completed','failed')),
  circle_id uuid references circles(id),
  created_at timestamptz default now()
);

-- Payment requests
create table if not exists payment_requests (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid references users(id) not null,
  to_user_id uuid references users(id) not null,
  amount_usdc numeric(20,6) not null,
  note text,
  status text default 'pending'
    check (status in ('pending','paid','cancelled','rejected','expired')),
  payment_id uuid references payments(id),
  expires_at timestamptz default (now() + interval '7 days'),
  created_at timestamptz default now()
);

-- Bill splits
create table if not exists splits (
  id uuid primary key default gen_random_uuid(),
  contract_split_id text unique, -- bytes32 splitId from SplitEscrow.createSplit; null = legacy off-chain split
  creator_id uuid references users(id) not null,
  circle_id uuid references circles(id),
  total_amount_usdc numeric(20,6) not null,
  collected_usdc numeric(20,6) default 0,
  description text not null,
  status text default 'open'
    check (status in ('open','complete','cancelled')),
  deadline timestamptz,
  created_at timestamptz default now()
);

-- Split members
create table if not exists split_members (
  split_id uuid references splits(id) not null,
  user_id uuid references users(id) not null,
  amount_owed_usdc numeric(20,6) not null,
  paid boolean default false,
  payment_id uuid references payments(id),
  paid_at timestamptz,
  refunded_at timestamptz, -- set when the member claims their refund from a cancelled or expired escrow split
  primary key (split_id, user_id)
);

-- Goal pools (group savings — variable contributions toward a shared
-- target, held in GoalPool.sol on-chain; withdrawal requires every member
-- to approve, unlike splits' fixed-share auto-release).
create table if not exists circle_goals (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles(id) not null,
  contract_goal_id text unique, -- bytes32 goalId from GoalPool.createGoal, set once confirmed on-chain
  creator_id uuid references users(id) not null,
  target_amount_usdc numeric(20,6) not null,
  collected_usdc numeric(20,6) default 0,
  description text not null,
  status text default 'open'
    check (status in ('open','withdrawn','cancelled')),
  dissolve_at timestamptz,          -- when the on-chain exit countdown ends (null = none running)
  dissolve_initiator_id uuid references users(id),
  created_at timestamptz default now()
);

-- Goal members — everyone allowed to contribute and required to approve
-- a withdrawal. Membership is fixed at goal creation (must match the
-- on-chain member list passed to GoalPool.createGoal).
create table if not exists goal_members (
  goal_id uuid references circle_goals(id) not null,
  user_id uuid references users(id) not null,
  primary key (goal_id, user_id)
);

-- Individual contributions toward a goal (any member, any amount, any
-- number of times).
create table if not exists goal_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid references circle_goals(id) not null,
  user_id uuid references users(id) not null,
  amount_usdc numeric(20,6) not null,
  tx_hash text unique, -- one contribution per on-chain transaction
  created_at timestamptz default now()
);

-- A request to withdraw the full pooled balance to a recipient. Only one
-- may be pending per goal at a time (enforced on-chain and mirrored here).
create table if not exists goal_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid references circle_goals(id) not null,
  contract_withdrawal_id text unique, -- on-chain withdrawalId (uint256, as text)
  requested_by uuid references users(id) not null,
  recipient_user_id uuid references users(id) not null,
  amount_usdc numeric(20,6) not null,
  status text default 'pending'
    check (status in ('pending','executed','cancelled')),
  tx_hash text, -- set once the withdrawal executes on-chain
  created_at timestamptz default now()
);

-- One row per member who has approved a given withdrawal request.
create table if not exists goal_withdrawal_approvals (
  withdrawal_id uuid references goal_withdrawal_requests(id) not null,
  user_id uuid references users(id) not null,
  approved_at timestamptz default now(),
  primary key (withdrawal_id, user_id)
);

-- Bank accounts (saved for offramp; numbers AES-encrypted server-side)
create table if not exists bank_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) not null,
  bank_name text not null,
  bank_code text not null,
  account_number_encrypted text not null,
  account_last4 text,
  account_name text not null,
  country text not null,
  currency text not null,
  is_default boolean default false,
  created_at timestamptz default now()
);

-- Offramp payouts
create table if not exists offramp_payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) not null,
  amount_usdc numeric(20,6) not null,
  fee_usdc numeric(20,6) not null,
  net_usdc numeric(20,6) not null,
  target_currency text not null,
  expected_amount numeric(20,2),
  bank_account_id uuid references bank_accounts(id),
  yellow_card_payout_id text,
  deposit_tx_hash text unique, -- Arc tx that moved the user's USDC to the collection wallet; one payout per deposit
  status text default 'pending'
    check (status in ('pending','processing','completed','failed')),
  tracking_ref text,
  created_at timestamptz default now(),
  completed_at timestamptz
);

-- Activity feed (denormalized for fast reads)
create table if not exists activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) not null,
  type text not null
    check (type in ('payment_sent','payment_received','request_received','request_sent',
                    'request_paid','request_rejected','request_declined','split_created',
                    'split_paid','split_complete','offramp_completed','offramp_failed',
                    'circle_joined','goal_created','goal_target_reached',
                    'goal_withdrawal_requested','goal_withdrawn')),
  reference_id uuid,
  actor_id uuid references users(id),
  amount_usdc numeric(20,6),
  note text,
  read boolean default false,
  created_at timestamptz default now()
);

-- Atomic sender/recipient totals bump (called from /api/payments/send)
create or replace function increment_user_totals(
  sender_id uuid,
  recipient_id uuid,
  amount numeric
) returns void language sql as $$
  update users set total_sent = total_sent + amount where id = sender_id;
  update users set total_received = total_received + amount where id = recipient_id;
$$;

-- Indexes
create index if not exists idx_users_username on users(username);
create index if not exists idx_users_phone on users(phone);
create index if not exists idx_users_referred_by on users(referred_by);
create index if not exists idx_payments_from on payments(from_user_id);
create index if not exists idx_payments_to on payments(to_user_id);
create index if not exists idx_payments_created on payments(created_at desc);
create index if not exists idx_requests_to on payment_requests(to_user_id, status);
create index if not exists idx_splits_creator on splits(creator_id);
create index if not exists idx_activity_user on activity(user_id, created_at desc);
create index if not exists idx_activity_unread on activity(user_id, read);
create index if not exists idx_friendships_user on friendships(user_id);
create index if not exists idx_circle_goals_circle on circle_goals(circle_id);
create index if not exists idx_goal_contributions_goal on goal_contributions(goal_id);
create index if not exists idx_goal_withdrawal_requests_goal on goal_withdrawal_requests(goal_id);

-- RLS: the app uses the service-role key server-side; lock tables down for anon
alter table users enable row level security;
alter table friendships enable row level security;
alter table circles enable row level security;
alter table circle_members enable row level security;
alter table payments enable row level security;
alter table payment_requests enable row level security;
alter table splits enable row level security;
alter table split_members enable row level security;
alter table bank_accounts enable row level security;
alter table offramp_payouts enable row level security;
alter table activity enable row level security;
alter table circle_goals enable row level security;
alter table goal_members enable row level security;
alter table goal_contributions enable row level security;
alter table goal_withdrawal_requests enable row level security;
alter table goal_withdrawal_approvals enable row level security;

-- Authenticated users may read their own activity/payments directly (Realtime)
create policy "own activity" on activity for select using (auth.uid() = user_id);
create policy "own payments" on payments for select
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);
create policy "own requests" on payment_requests for select
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);
create policy "goal members can read" on circle_goals for select
  using (exists (
    select 1 from goal_members where goal_members.goal_id = circle_goals.id and goal_members.user_id = auth.uid()
  ));
create policy "goal contributions readable by goal members" on goal_contributions for select
  using (exists (
    select 1 from goal_members where goal_members.goal_id = goal_contributions.goal_id and goal_members.user_id = auth.uid()
  ));
create policy "goal withdrawals readable by goal members" on goal_withdrawal_requests for select
  using (exists (
    select 1 from goal_members
    where goal_members.goal_id = goal_withdrawal_requests.goal_id and goal_members.user_id = auth.uid()
  ));

-- Realtime
alter publication supabase_realtime add table activity;
alter publication supabase_realtime add table payments;
alter publication supabase_realtime add table payment_requests;
alter publication supabase_realtime add table split_members;
alter publication supabase_realtime add table offramp_payouts;
alter publication supabase_realtime add table circle_goals;
alter publication supabase_realtime add table goal_contributions;
alter publication supabase_realtime add table goal_withdrawal_requests;
alter publication supabase_realtime add table goal_withdrawal_approvals;

-- Web push subscriptions: one row per browser/device a user has allowed notifications on.
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz default now()
);

create index if not exists idx_push_subscriptions_user on push_subscriptions(user_id);

-- Only the server (service role) reads or writes these; the keys must never reach other clients.
alter table push_subscriptions enable row level security;

-- Personal savings held in SavingsVault (see migrations/012_savings.sql).
create table if not exists savings_positions (
  user_id uuid references users(id) on delete cascade not null,
  vault text not null,
  position_id integer not null,
  name text not null,
  created_at timestamptz default now(),
  primary key (user_id, vault, position_id)
);

create table if not exists savings_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  vault text not null,
  position_id integer not null,
  type text not null check (type in ('open','deposit','withdraw','break')),
  amount_usdc numeric(20,6) not null, -- moved into savings, or returned to the wallet
  fee_usdc numeric(20,6) not null default 0, -- early-break penalty
  tx_hash text unique not null, -- one movement per on-chain transaction
  created_at timestamptz default now()
);

create index if not exists idx_savings_movements_user on savings_movements(user_id, created_at desc);

-- Only the server (service role) reads or writes these.
alter table savings_positions enable row level security;
alter table savings_movements enable row level security;

-- Accounts (see migrations/013_accounts.sql).
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  name text not null,
  auto_type text not null default 'none' check (auto_type in ('none','percent','fixed')),
  auto_value numeric(20,6) not null default 0, -- percent of incoming money, or USDC per payment in
  auto_since timestamptz, -- the automatic rule only applies to money that arrives after this
  created_at timestamptz default now(),
  unique (user_id, name)
);

create table if not exists account_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade not null,
  account_id uuid references accounts(id) on delete cascade not null,
  amount_usdc numeric(20,6) not null, -- positive adds to the account, negative takes out
  type text not null check (type in ('add','auto','take','move','spend')),
  payment_id uuid references payments(id), -- the money in (auto) or out (spend) behind this entry
  created_at timestamptz default now(),
  unique (account_id, payment_id, type) -- one payment fills an account once
);

-- A payment can be spent from one account only.
create unique index if not exists idx_account_entries_spend on account_entries(payment_id) where type = 'spend';
create index if not exists idx_account_entries_user on account_entries(user_id, created_at desc);

-- Only the server (service role) reads or writes these.
alter table accounts enable row level security;
alter table account_entries enable row level security;

-- Requests into an account (see migrations/014_request_into_account.sql).
alter table payment_requests add column if not exists into_account_id uuid references accounts(id) on delete set null;

-- Personal and income details (see migrations/015_profile_details.sql).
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

-- Scheduled money and Nearby. Only the server (service role) reads or writes these.

-- A reminder that comes round. Nothing is ever sent without the owner's PIN.
create table if not exists scheduled_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  -- Who to pay; null for a reminder about money paid some other way.
  to_username text,
  amount_usdc numeric(20,6) check (amount_usdc > 0),
  category text,
  every text not null check (every in ('week', 'month')),
  next_date date not null,
  -- The day of the month it was set for, so a short month does not move it for good.
  day_of_month integer not null check (day_of_month between 1 and 31),
  created_at timestamptz default now()
);
create index if not exists scheduled_payments_user_idx on scheduled_payments (user_id, next_date);
alter table scheduled_payments enable row level security;

-- Where someone is, held only while their Nearby screen is open.
create table if not exists nearby_presence (
  user_id uuid primary key references users(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  seen_at timestamptz not null default now()
);
alter table nearby_presence enable row level security;

-- Tracking: what payments were for, monthly limits, and business profiles.
-- Only the server (service role) reads or writes these; nothing is open to the public key.

-- What the payer said a payment was for. `ref` is the id of the payment or cash out.
create table if not exists payment_categories (
  user_id uuid not null references users(id) on delete cascade,
  ref text not null,
  category text not null,
  -- Who was paid, so the next payment to them can suggest the same.
  to_user_id uuid references users(id) on delete cascade,
  updated_at timestamptz default now(),
  primary key (user_id, ref)
);
create index if not exists payment_categories_to_idx on payment_categories (to_user_id, category);
alter table payment_categories enable row level security;

-- A monthly limit per category. It warns; it never blocks a payment.
create table if not exists budgets (
  user_id uuid not null references users(id) on delete cascade,
  category text not null,
  limit_usdc numeric(20,6) not null check (limit_usdc > 0),
  updated_at timestamptz default now(),
  primary key (user_id, category)
);
alter table budgets enable row level security;

-- Room added to one category for one month ('2026-12').
create table if not exists budget_extras (
  user_id uuid not null references users(id) on delete cascade,
  category text not null,
  month text not null,
  amount_usdc numeric(20,6) not null check (amount_usdc > 0),
  updated_at timestamptz default now(),
  primary key (user_id, category, month)
);
alter table budget_extras enable row level security;

-- People who sell something. With no category, what their customers choose decides the suggestion.
create table if not exists business_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  business_name text not null,
  category text,
  updated_at timestamptz default now()
);
alter table business_profiles enable row level security;

-- Cash spending people write down themselves, so their month covers more than what moved in Coven.
-- No money moves. Only the server (service role) reads or writes this; nothing is open to the public key.
create table if not exists cash_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  -- What was typed, and in which currency.
  amount numeric(20,2) not null check (amount > 0),
  currency text not null,
  -- The same in dollars at the rate when it was written down, which is what charts add up.
  amount_usdc numeric(20,6) not null check (amount_usdc > 0),
  category text,
  note text,
  spent_at timestamptz not null default now(),
  created_at timestamptz default now()
);
create index if not exists cash_expenses_user_idx on cash_expenses (user_id, spent_at);
alter table cash_expenses enable row level security;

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

-- Reminding someone about a request or a split share they have not paid.
alter table activity drop constraint if exists activity_type_check;
alter table activity add constraint activity_type_check
  check (type in ('payment_sent','payment_received','request_received','request_sent',
                  'request_paid','request_rejected','request_declined','split_created',
                  'split_paid','split_complete','offramp_completed','offramp_failed',
                  'circle_joined','goal_created','goal_target_reached',
                  'goal_withdrawal_requested','goal_withdrawn','payment_reminder'));

-- People someone has blocked after a request they did not trust. A blocked person cannot request
-- money from them again. Each row is also the report we can look at.
create table if not exists blocks (
  user_id uuid not null references users(id) on delete cascade,
  blocked_id uuid not null references users(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, blocked_id)
);
alter table blocks enable row level security;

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

-- A suspended account cannot ask others for money or invite them. It can still sign in and move
-- its own money. Only the server writes this column: users have no update policy.
alter table users add column if not exists suspended_at timestamptz;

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

-- Auto-add: move a set amount into an account on a schedule, from Main or another account. This is
-- bookkeeping over one wallet, like the accounts themselves: nothing moves on-chain.
create table if not exists account_schedules (
  account_id uuid primary key references accounts(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  -- Null is Main.
  from_account_id uuid references accounts(id) on delete cascade,
  amount_usdc numeric(20, 6) not null check (amount_usdc > 0),
  every text not null check (every in ('day', 'week', 'month', '3m')),
  next_at timestamptz not null default now(),
  -- Null runs until it is stopped.
  times_left integer check (times_left > 0)
);
create index if not exists idx_account_schedules_next on account_schedules(next_at);
alter table account_schedules enable row level security;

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

-- Setting a little aside each time you pay: round up, or a percent. It only relabels money in the
-- wallet; nothing moves on the chain.
alter table accounts add column if not exists spend_rule text not null default 'none' check (spend_rule in ('none','round','percent'));
alter table accounts add column if not exists spend_value numeric(20,6) not null default 0;
alter table accounts add column if not exists spend_since timestamptz; -- only payments after this count

alter table account_entries drop constraint if exists account_entries_type_check;
alter table account_entries add constraint account_entries_type_check
  check (type in ('add','auto','take','move','spend','spare'));

-- A payment sets money aside once.
create unique index if not exists idx_account_entries_spare on account_entries(payment_id) where type = 'spare';

-- What "Other" was, in the payer's own words. Seen only by them.
alter table payment_categories add column if not exists detail text check (char_length(detail) <= 30);
