-- What "Other" was, in the payer's own words. Seen only by them.
alter table payment_categories add column if not exists detail text check (char_length(detail) <= 30);

