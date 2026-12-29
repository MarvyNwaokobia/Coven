# Coven to-do

## Next
- [ ] Nearby: offer the person standing with you (by location, only while the screen is open)
- [ ] Tracking: savings progress, payment status
- [ ] Budgeting: one overall monthly limit, scheduled money
- [ ] Category chips when paying a request or a split (today they are sorted from Your month)
- [ ] Yield: demo only; the rates shown today are examples

## Features
- [ ] Who owes what, with reminders
- [ ] Exchange quotes and invoices
- [ ] Auto-save: scheduled, on spend and on receive
- [ ] Savings notifications
- [ ] Cash out (waiting on the payout provider)
- [ ] Paying from another blockchain

## Check by hand
- [ ] Run migration 017 on testnet and mainnet
- [ ] Categories, limits and seller sales with two real accounts
- [ ] Lock money with one PIN on testnet
- [ ] Pull to refresh on a phone

## Before real money or launch
- [ ] Bring the mainnet database back and run the migrations
- [ ] Outside audit before locks and goals go on mainnet
- [ ] Update Terms and privacy for the personal details, categories and business names now kept
- [ ] Company registration and the legal side of holding funds

## Done recently
- [x] Categories, Your month, category limits, seller sales and "usual now" people
- [x] Accounts, locks and goals, themes and the new Home
- [x] Searchable banks and currencies, currency settings
- [x] Profile with country code, view and edit, and a salary rule
- [x] Faucet deposits show in History straight away

## Cash logging
- [ ] Run `frontend/supabase/migrations/018_cash_expenses.sql` on testnet, and later mainnet.
- [ ] Before cash out opens: a cash out already counts as spending, so logging the cash it became would count it twice.


## Customer service