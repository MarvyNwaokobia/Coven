-- A money request can name the account the money should land in once it is paid.
alter table payment_requests add column if not exists into_account_id uuid references accounts(id) on delete set null;

