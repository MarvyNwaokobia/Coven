# Coven to-do

## Next
Nothing left from this round. It is live; see Check by hand.

## Features
- [ ] Who owes what, with reminders
- [ ] Exchange quotes and invoices
- [ ] Auto-save: scheduled, on spend and on receive
- [ ] Savings notifications
- [ ] Cash out (waiting on the payout provider)
- [ ] Paying from another blockchain

## Check by hand
- [ ] Run migration 017 on mainnet (testnet is done)
- [ ] Run `frontend/supabase/migrations/019_scheduled_and_nearby.sql` on mainnet (testnet is done)
- [ ] Nearby with two phones side by side
- [ ] A scheduled payment from reminder to paid
- [ ] Categories, limits and seller sales with two real accounts
- [ ] Lock money with one PIN on testnet
- [ ] Pull to refresh on a phone

## Before real money or launch
- [ ] Bring the mainnet database back and run the migrations
- [ ] Outside audit before locks and goals go on mainnet
- [ ] Update Terms and privacy for the personal details, categories, business names and Nearby location now kept
- [ ] Scheduled money only reminds inside the app; phone notifications would need a push service
- [ ] Company registration and the legal side of holding funds

## Done recently
- [x] Category chips on requests and splits, one overall monthly limit, saving progress with example earnings, scheduled money, payment status, Nearby
- [x] Categories, Your month, category limits, seller sales and "usual now" people
- [x] Accounts, locks and goals, themes and the new Home
- [x] Searchable banks and currencies, currency settings
- [x] Profile with country code, view and edit, and a salary rule
- [x] Faucet deposits show in History straight away

## Cash logging
- [ ] Run `frontend/supabase/migrations/018_cash_expenses.sql` on mainnet (testnet is done).
- [ ] Before cash out opens: a cash out already counts as spending, so logging the cash it became would count it twice.


## Customer service
- [ ] Help page with a chat assistant for problems and questions (later)

## Account deletion

- Run `020_account_deletion.sql` on testnet, then mainnet.
- Terms still need the company's registered address and a lawyer's check.
- The app does not check age or record a parent's consent.

## Who owes what

- Live on testnet. `021_payment_reminders.sql` is run there; mainnet still needs it.
- Run `022_blocks.sql` on testnet, then mainnet, so people can block scam requests.


## Generating revenue

## Protection

- Run `023_circle_invites.sql` on testnet, then mainnet. Until then circles cannot invite anyone.
- Leave circle and Invite more people are built.
- Reports are listed under Settings → Reports for the team (`ADMIN_EMAILS`, migration 024). Nobody is alerted, and accounts cannot be suspended from the page.
