# Coven to-do

## Next

## Features
- [ ] Saving when you spend or receive, straight into a lock or goal (accounts have it; locks and goals need their own design)
- [ ] Hand check: an alert arrives when a lock opens and when scheduled money is due
- [ ] Cash out to your own bank or mobile money (waiting on the payout provider; try business verification again as Kobia Orbis)
- [ ] Pay someone else's bank or mobile money from your USDC (first ask the provider whether users may pay other people, and what checks and licences it needs)
- [ ] Connect the two cash out screens (my account, someone else) to a real provider; they run on localhost with a pretend one
- [ ] Add money: pay in local currency from a bank or mobile money and receive USDC
- [ ] Ask Yellow Card which countries they cover for paying out and adding money (Ghana and Qatar are not confirmed)
- [ ] Paying from another blockchain
- [ ] Shareable profiles, when needed (such as a seller's page), with the owner choosing what is shown

## Generating revenue
- [ ] Decide how Coven earns

## Check by hand (covenpay.com is testnet)
- [ ] Lock the phone, have the spare account pay you, and see the notification arrive
- [ ] On the iPhone, New invoice and History date filters no longer slide sideways
- [ ] Send, pay and decline an invoice with two accounts
- [ ] The exchange quote before paying, with your currency set to naira
- [ ] Settings → Reports shows when signed in as the team, and a report alerts that phone
- [ ] Suspend a spare account, try to request from it, then lift it
- [ ] Delete account, with a spare account
- [ ] Lock money with one PIN
- [ ] Auto-add every 3 minutes on localhost
- [ ] A plan bigger than the balance: it waits, pauses after 3 misses, and resumes
- [ ] Auto-save into a goal every 3 minutes on localhost, with a PIN
- [ ] Pay a request from Who owes what, with a PIN
- [ ] Nearby with two phones side by side
- [ ] A scheduled payment from reminder to paid
- [ ] Categories, limits and seller sales with two real accounts
- [ ] Pull to refresh on a phone

## Mainnet and launch
- [ ] Bring the mainnet database back, then run migrations 008 to 033 (016 first: it protects email addresses)
- [ ] Add `ADMIN_EMAILS` to the mainnet project in Vercel
- [ ] Outside audit before locks and goals go on mainnet
- [ ] Before cash out opens: stop a cash out and the same cash being logged counting twice
- [ ] Company registered address in the Terms
- [ ] Lawyer's check: Terms, children's consent (age is not checked), data registration, holding funds

## Done recently
- [x] Invoices can be priced in local currency and are paid in USDC (migration 033 run on testnet; a naira invoice sent and paid)
- [x] Removed the profile page; looking someone up needs a sign-in and returns only their picture
- [x] A phone with alerts on is saved again when the app opens, so "on" means the server has it
- [x] "Other" asks what it was, optionally
- [x] Sign out ends this device only (all devices is a separate choice); an ended sign-in asks you to sign in instead of showing "Unauthorized"
- [x] Unpaid invoices show under Owed to you and You owe, with reminders
- [x] Save when you pay: round up or a percent, into one account (live, and seen working). Saving from money coming in was already there
- [x] Pages no longer slide sideways on iPhone (date boxes)
- [x] Help answers checked and good
- [x] Invoices, and an exchange quote before paying (migration 030 run on testnet)
- [x] Auto-save into a lock or goal, live on testnet with its key in Vercel
- [x] Low balance: plans wait, warn a day before, pause after 3 misses, and can be skipped, changed or paused on one screen
- [x] Auto-add into any account on a schedule, from a chosen account (migration 028 run on testnet)
- [x] Own lock length, and ready-made or own number of turns
- [x] Payments over the balance are refused before the PIN
- [x] A way into locks and goals from Home
- [x] Reports with an optional reason, a page for the team, team alerts and suspension
- [x] Decline a request with an optional reason
- [x] Leave a circle, invite more people, and join only by accepting
- [x] Warnings on risky requests, blocking, and unblocking in Settings
- [x] Who owes what, with reminders, part payments and paying in place
- [x] Delete account, and updated Terms and privacy
- [x] Categories, Your month, limits, cash logging, scheduled money, Nearby
