-- Invoices priced in a local currency. The payer sends USDC at the rate when they pay.
-- Empty for an invoice priced in USDC. total_usdc is then the last worked-out equivalent.
alter table invoices add column if not exists currency text;
alter table invoices add column if not exists local_total numeric(20, 2) check (local_total > 0);
-- The USDC amount held for the payer while they confirm, and when it was worked out.
alter table invoices add column if not exists quoted_usdc numeric(20, 6);
alter table invoices add column if not exists quoted_at timestamptz;
