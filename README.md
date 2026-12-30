# Coven

**Your money and your people, in one place.** Send and request money by @username, split bills, save alone or together, and see where it all goes. Money is held in USDC and payments settle on Arc, where USDC is also the gas token.

---

## What Coven is

Coven is a payments and money management app. People sign in with Google, claim a permanent `@username` and set a PIN, with no seed phrase and no 42-character addresses. Behind each account is a Circle user-controlled wallet.

It is for anyone who moves money with people they know: flatmates, families, teams, friends in another country, and sellers getting paid by their customers.

---

## Features

| Area | What you can do |
|---|---|
| **Pay** | Send by @username or QR code, find people nearby, keep a list of scheduled money with reminders |
| **Get paid** | Requests, invoices, part payments, reminders and a view of who owes what |
| **Together** | Circles, bill splits held on-chain until everyone has paid, group goals that need every member's approval to release |
| **Save** | Accounts that divide one balance, auto-add on a schedule or from money coming in, saving a little on each payment |
| **Locks and goals** | Lock money until a date or save toward a target, with optional auto-save (testnet only until audited) |
| **Track** | Spending by category and account, monthly limits, cash you log yourself, CSV and PDF statements |
| **Sell** | Turn on selling and see each sale, with today's and this month's totals |
| **Safety** | Warnings on risky requests, blocking, reporting and account suspension |
| **App** | Installs to the home screen, push alerts, balance in your own currency, hidden balances, built-in help |

### Not available yet

- **Cash out to a bank.** The flow exists in code and is switched off. The payout client has not been tested against the provider's API.
- **Paying from another blockchain.** The CCTP relay on Arc is built; the sending side is not.

---

## Why Arc

- **USDC is the gas token.** There is no second asset to buy before a new user can move money.
- **Final on inclusion.** One confirmation is final, so the backend treats `tx.wait()` as settled.
- **Small, predictable fees**, about a cent a transaction.

---

## How a payment works

1. **Send.** Pick a person by `@username`, enter an amount and confirm with your PIN.
2. **Sign.** The app runs a Circle PIN challenge. The server never receives the PIN.
3. **Settle.** The transaction lands on Arc and is final on inclusion.
4. **Verify.** The server fetches the transaction from Circle and checks wallet, destination and amount before recording it, so a made-up transaction id is never accepted as paid.
5. **Notify.** Both people see it through Supabase Realtime, and can get a push alert.

---

## Architecture

```
Next.js 16 app (mobile-first PWA)
        |
Next.js API routes: PIN challenges, transfer verification, scheduled jobs
        |
        +-- Supabase: Postgres, Realtime, Auth, Storage
        +-- Circle: user-controlled wallets
        +-- Arc: PayCircle, SplitEscrow, GoalPool, SavingsVault
```

| Layer | Choice |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind v4 |
| Backend | Next.js API routes |
| Database | Supabase (Postgres, Realtime, Storage, row-level security) |
| Chain | Arc, testnet (`5042002`) and mainnet (`5042`), one network per deployment |
| Wallets | Circle Programmable Wallets (user-controlled, SCA) |
| Auth | Supabase Auth with Google |
| Contracts | Solidity 0.8.24, Foundry, OpenZeppelin |

---

## Smart contracts

- **`PayCircle`**: fee-bearing sends and group payouts in one transaction.
- **`SplitEscrow`**: holds each share of a bill, releases when the full amount is in, and refunds if the split is cancelled or expires.
- **`GoalPool`**: group savings. Releasing the pot needs every contributing member's approval.
- **`SavingsVault`**: personal locks and targets. Testnet only until audited.

| Contract | Arc Testnet | Arc Mainnet |
|---|---|---|
| PayCircle | [`0x6F76236742b87376Ef7d27E12968C796081Ed068`](https://explorer.testnet.arc.io/address/0x6F76236742b87376Ef7d27E12968C796081Ed068) | [`0x55dDEC87598FBc99Beeba0360cBe85e29AF84316`](https://explorer.arc.io/address/0x55dDEC87598FBc99Beeba0360cBe85e29AF84316) |
| SplitEscrow | [`0x2aE96b391a9cd89fFFCeDC1c1528E1CEC79DEE35`](https://explorer.testnet.arc.io/address/0x2aE96b391a9cd89fFFCeDC1c1528E1CEC79DEE35) | [`0x75cf05795927836c725Ddcc2D2Cda7F3CFc27188`](https://explorer.arc.io/address/0x75cf05795927836c725Ddcc2D2Cda7F3CFc27188) |
| GoalPool | [`0xf07D6A07313C3D470f8D3305ABC659fDD2462563`](https://explorer.testnet.arc.io/address/0xf07D6A07313C3D470f8D3305ABC659fDD2462563) | [`0xD41B6766b4c290814aAC77D1A7E48BCE3C1d928C`](https://explorer.arc.io/address/0xD41B6766b4c290814aAC77D1A7E48BCE3C1d928C) |

The contracts have not had an outside audit.

> **Arc's two decimal formats:** native USDC has 18 decimals (gas, `msg.value`), the ERC-20 interface has 6 (`transfer`, `balanceOf`). All contract and app math uses 6. See [`docs/ARC_TESTNET.md`](docs/ARC_TESTNET.md).

---

## Getting started

**Requires** Node 20+, pnpm, a Supabase project, a Circle developer account, and [Foundry](https://book.getfoundry.sh) if you're touching contracts.

```bash
git clone https://github.com/MarvyNwaokobia/Coven.git
cd Coven/frontend
pnpm install
cp .env.example .env.local     # then fill it in — see below
pnpm dev                       # http://localhost:3000
```

**Database.** In the Supabase SQL editor, run `supabase/schema.sql`, then each file in `supabase/migrations/` in numeric order.

**Auth.** Enable the Google provider in Supabase → Authentication → Providers. Add `https://<project>.supabase.co/auth/v1/callback` as an authorized redirect URI in Google Cloud, and `${NEXT_PUBLIC_APP_URL}/auth/callback` to Supabase's Redirect URLs allowlist.

**Environment.** Every key in `.env.example` is read by the app; the file documents where each value comes from. The ones without public defaults:

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API |
| `CIRCLE_API_KEY`, `NEXT_PUBLIC_CIRCLE_APP_ID` | Circle Console → Wallets → User Controlled |
| `RELAYER_PRIVATE_KEY` | Any funded Arc key — relays CCTP mints. Fund at [faucet.circle.com](https://faucet.circle.com) |
| `ENCRYPTION_KEY` | `openssl rand -hex 32` — AES-256-GCM key for bank account numbers at rest |
| `YELLOW_CARD_API_KEY`, `YELLOW_CARD_API_SECRET`, `OFFRAMP_COLLECTION_ADDRESS` | Leave unset. Cash out stays off without them |

Never commit `.env.local` — `.env*` is gitignored.

### Contracts

```bash
cd contract
forge install && forge test

# Deploy. --legacy is required: forge doesn't know chain 5042002 for EIP-1559 yet.
forge script script/Deploy.s.sol:DeployScript \
  --rpc-url $ARC_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY --broadcast --legacy
```

---

## Repo layout

```
contract/               Foundry workspace
  src/                  PayCircle · SplitEscrow · GoalPool · SavingsVault
  test/                 Forge test suites
  script/               Deploy scripts
frontend/
  app/                  Pages + API routes (App Router)
  components/           Shared UI
  lib/
    circle/             Programmable Wallets, PIN challenges, transfer verification
    cctp/               CCTP v2 burn + Arc relay
    yellowcard/         Offramp client
    contracts/          ethers clients + ABIs for the Arc contracts
    server/             Activity, notifications, inbound sync
  supabase/             schema.sql + migrations
docs/
  SPEC.md               Full product + technical spec
  ARC_TESTNET.md        Arc network reference: addresses, gas, EVM differences
```

---

## Tests

```bash
cd frontend && pnpm test    # API routes, with the network faked
cd contract && forge test
```

---

## Security model

- **User-controlled wallets.** Payments need the user's PIN. Auto-save is authorised with the PIN once, for one plan.
- **Server-verified payments.** Nothing is recorded as paid because the client said so.
- **Shared money needs everyone.** A group goal cannot be emptied by one person or a majority.
- **Encrypted bank details.** Account numbers are encrypted with AES-256-GCM before storage.
- **Row-level security** scopes database reads and writes to the signed-in user.

---

## Roadmap

- Cash out to a bank through a payout partner
- Paying from other blockchains
- Saving when you spend or receive, straight into a lock or goal
- An outside audit before locks and goals reach mainnet

---

## Docs

- [Product & technical spec](docs/SPEC.md)
- [Arc testnet reference](docs/ARC_TESTNET.md)

---

*Coven: your money and your people, in one place. Built on Arc.*
