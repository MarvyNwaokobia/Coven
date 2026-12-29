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
