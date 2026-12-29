# Coven to-do

## Next
Nothing left from the last round; see Check by hand.

## Features
- [ ] Read through the help answers and tell me what people ask that they miss
- [ ] Savings and scheduled money alerts: run migration 026, add `CRON_SECRET` in Vercel
- [ ] Auto-save: scheduled, on spend and on receive
- [ ] Exchange quotes and invoices
- [ ] Hand check: an alert arrives when a lock opens and when scheduled money is due
- [ ] Cash out (waiting on the payout provider; try business verification again as Kobia Orbis)
- [ ] Paying from another blockchain

## Generating revenue
- [ ] Decide how Coven earns

## Check by hand (covenpay.com is testnet)
- [ ] Settings → Reports shows when signed in as the team, and a report alerts that phone
- [ ] Suspend a spare account, try to request from it, then lift it
- [ ] Delete account, with a spare account
- [ ] Lock money with one PIN
- [ ] Pay a request from Who owes what, with a PIN
- [ ] Nearby with two phones side by side
- [ ] A scheduled payment from reminder to paid
- [ ] Categories, limits and seller sales with two real accounts
- [ ] Pull to refresh on a phone

## Mainnet and launch
- [ ] Bring the mainnet database back, then run migrations 008 to 026 (016 first: it protects email addresses)
- [ ] Add `ADMIN_EMAILS` to the mainnet project in Vercel
- [ ] Outside audit before locks and goals go on mainnet
- [ ] Before cash out opens: stop a cash out and the same cash being logged counting twice
- [ ] Company registered address in the Terms
- [ ] Lawyer's check: Terms, children's consent (age is not checked), data registration, holding funds

## Done recently
- [x] Reports with an optional reason, a page for the team, team alerts and suspension
- [x] Decline a request with an optional reason
- [x] Leave a circle, invite more people, and join only by accepting
- [x] Warnings on risky requests, blocking, and unblocking in Settings
- [x] Who owes what, with reminders, part payments and paying in place
- [x] Delete account, and updated Terms and privacy
- [x] Categories, Your month, limits, cash logging, scheduled money, Nearby
