import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CovenMark } from "@/components/Icons";
import { TELEGRAM_URL } from "@/lib/community";

export const metadata: Metadata = {
  title: "Terms and privacy · Coven",
  description: "How Coven works, what you agree to when you use it, and what we keep about you.",
};

// Plain-language terms and privacy summary. Keep it in step with what the app really does: when a
// feature, a provider or the data we store changes, change this page too.
const VERSION = "0.2 (draft, pending review)";
const UPDATED = "29 December 2026";

function Sec({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-extrabold tracking-tight text-ink">
        {n}. {title}
      </h2>
      <div className="space-y-3 text-sm leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export default function TermsPage() {
  return (
    <div className="flex-1 bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5 rounded-lg transition-opacity hover:opacity-70">
            <CovenMark className="h-7 w-7 text-accent" />
            <span className="text-lg font-extrabold tracking-tight">Coven</span>
          </Link>
          <Link href="/signup" className="rounded-lg bg-ink px-3.5 py-2 text-sm font-bold text-surface hover:bg-ink-2">
            Open the app
          </Link>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-3xl space-y-9 px-5 py-10">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight">Terms and privacy</h1>
          <p className="text-sm text-ink-mute">
            Version {VERSION} · Last updated {UPDATED}
          </p>
          <p className="text-sm leading-relaxed text-ink-soft">
            This is the short version in plain language. By using Coven you agree to it. If you do not agree, please
            do not use Coven.
          </p>
        </div>

        <Sec n={1} title="What Coven is">
          <p>
            Coven is run by <strong className="text-ink">Kobia Orbis Limited</strong> (&quot;we&quot;, &quot;us&quot;).
          </p>
          <p>
            Coven is software for sending, receiving, splitting and saving USDC with other people on the Arc network,
            using an @username instead of a long wallet address. It also helps you see and plan your spending. Coven is not a bank, and a Coven account is not a bank
            account.
          </p>
          <p>
            Your USDC sits in a wallet that is set up for you, and payments from it need your PIN. Some features, such as
            bill splits and savings goals, lock USDC in a smart contract until that feature&apos;s rules are met. The rules
            are shown before you confirm.
          </p>
        </Sec>

        <Sec n={2} title="Mainnet and testnet">
          <p>
            Coven runs on two networks. On <strong className="text-ink">Arc Mainnet</strong> USDC is real money. On{" "}
            <strong className="text-ink">Arc Testnet</strong> it is free test money with no value. The network you are on
            is shown in Settings.
          </p>
          <p>
            The testnet is for trying things out. It can be reset, changed or switched off at any time, and accounts,
            balances and history on it can be lost.
          </p>
        </Sec>

        <Sec n={3} title="Your account">
          <Bullets
            items={[
              "You sign in with Google and choose an @username. If you are under 18, you may use Coven only with your parent or guardian's consent.",
              "You are responsible for your Google account, your device and your PIN.",
              "Coven will never ask for your PIN, a one-time code or a seed phrase. Anyone who does is not Coven.",
              "Keep your details accurate, and do not use someone else's account.",
            ]}
          />
        </Sec>

        <Sec n={4} title="Payments are final">
          <p>
            A payment on Arc cannot be reversed by Coven or by anyone else. Check the @username and the amount before you
            confirm. If you send money to the wrong person, we cannot get it back, though you can ask them to return it. Warnings about people new to you help, but do not promise that anyone is safe.
          </p>
        </Sec>

        <Sec n={5} title="Fees">
          <p>
            Arc charges a small network fee, paid in USDC (about a cent). Coven may add a service fee to some payments.
            You see any fee before you confirm.
          </p>
          <p>
            Locks and goals are offered on the testnet only. Taking money out of a lock early costs 2% of it. Any rate or
            earnings shown beside them is an example: nothing is earned or paid.
          </p>
          <p>
            If you turn on auto-save, you approve an amount, how often and how many times. Coven may then move up to that
            amount from your wallet into the plan you chose, once in each period, and nowhere else. A turn is skipped if
            Main does not hold enough. You can stop it at any time. It runs once a day, so it can be up to a day late.
          </p>
        </Sec>

        <Sec n={6} title="Cash out">
          <p>
            Cash out to a bank goes through a partner company, Yellow Card. It is not available to everyone yet, and where
            it is, the partner&apos;s rates, limits, checks and delays apply. We do not promise that cash out will be
            available in your country or at any given time.
          </p>
        </Sec>

        <Sec n={7} title="Accounts, limits, reminders and suggestions">
          <Bullets
            items={[
              "Accounts such as Savings or Family divide up the one wallet you have, to help you plan. They are not separate bank accounts.",
              "Monthly limits warn you. They never stop a payment.",
              "Scheduled money is a reminder inside the app. Nothing is sent until you confirm it with your PIN, and you should not rely on Coven alone to pay something on time.",
              "Charts, advice and suggested categories are worked out from what is recorded in Coven. They can be incomplete or wrong, and are not financial advice.",
              "Nearby uses your device's location, which can be inaccurate or faked. Check the @username before you send.",
            ]}
          />
        </Sec>

        <Sec n={8} title="What you must not do">
          <Bullets
            items={[
              "Break the law, including through fraud, money laundering or evading sanctions.",
              "Harass or deceive other people, or pretend to be someone else.",
              "Attack, overload or try to get around the security of Coven, its contracts or its partners.",
              "Create fake or duplicate accounts to collect testnet rewards or inflate activity.",
            ]}
          />
          <p>
            We can limit, suspend or close access to the app for anyone who does. We cannot move money out of your wallet,
            but we can stop the app from working for you. A suspended account cannot request money, send invoices or invite people, and what it was asking
            for is cancelled. It can still move its own money.
          </p>
        </Sec>

        <Sec n={9} title="Privacy: what we keep">
          <p>To run Coven we keep:</p>
          <Bullets
            items={[
              "From Google sign-in: your email, name and profile picture.",
              "Your @username, display name, picture and, if you add them, your phone number and a short line about you.",
              "Profile details, if you fill them in: full name, phone number, country, gender, job, employer, where your money comes from and your salary.",
              "Your wallet address and wallet ID.",
              "Payment records: who paid whom, the amount, the time, the transaction hash and any note. Also requests, invoices and the items on them, splits, circles and goals you take part in.",
              "What you set up to manage money: accounts, monthly limits, scheduled payments, the categories you give payments, cash spending you write down, and who you have blocked or reported.",
              "If you sell with Coven: your business name and what you sell.",
              "If you turn on alerts: what your browser gives us to send them to your device.",
              "For cash out: the bank name, the account name and the last four digits of the account number. The full number is encrypted.",
              "Who invited you, if you joined through an invite link.",
            ]}
          />
          <p>
            <strong className="text-ink">Location and Nearby.</strong> Coven asks for your location only when you tap
            Find under Nearby. While it is on, we hold your latest position to match you with people close by who also
            have it on. They see your @username and picture, never your position or distance. It is deleted when you
            press Stop or leave the screen. If the app closes before it can tell us, the position is no longer used after
            one minute and is deleted the next time anyone uses Nearby. We do not keep a history of where you have been.
          </p>
          <p>
            <strong className="text-ink">On your device.</strong> So that pages open quickly, the app saves your recent
            balances, history and settings in your browser. Signing out removes the saved balances and history.
          </p>
          <p>
            <strong className="text-ink">Who can see it.</strong> Your @username, display name and picture are visible to
            people who find or pay you. If your account has a phone number, someone who already knows the whole number can find you with it. Your business name
            is shown to people paying you. If you sell with Coven and at least five people have categorised their
            payments to you, others may be offered the most common category, without names or amounts. Your profile
            details, accounts, limits, categories, reminders and cash entries are shown, in the app, only to you. Blockchain
            transactions are public by design: anyone can see wallet addresses, amounts and counterparties on the
            explorer. On the testnet, a tracker that only the Coven team can open lists testers&apos; usernames, wallet
            addresses and activity, and you can see your own progress in Settings. That tracker does not exist on
            mainnet. We never publish your email or phone number.
          </p>
          <p>
            <strong className="text-ink">Who helps us run it.</strong> Google (sign-in), Circle (wallets and your PIN),
            Supabase (database), Vercel (hosting), your browser&apos;s notification service (alerts) and Yellow Card (cash
            out, only if you use it). We do not sell your personal data.
          </p>
          <p>
            <strong className="text-ink">Who is responsible.</strong> Kobia Orbis Limited is the data controller. We
            handle your personal data under the Nigeria Data Protection Act, 2023.
          </p>
          <p>
            <strong className="text-ink">Why we are allowed to use it.</strong>
          </p>
          <Bullets
            items={[
              "To provide what you signed up for: your account, wallet, payments and the money tools you use.",
              "Because you agreed: your location for Nearby, alerts, and the profile details you choose to add. You can withdraw this at any time by switching it off, removing the detail or asking us.",
              "Our legitimate interests: keeping Coven secure, stopping abuse and suggesting categories.",
              "The law: records we are required to keep or hand over.",
            ]}
          />
          <p>
            <strong className="text-ink">Outside Nigeria.</strong> The companies that help us run Coven process data in
            other countries, including the United States. Using Coven means your data is transferred to them so that we
            can provide the service.
          </p>
          <p>
            <strong className="text-ink">How long we keep it.</strong> While your account is open. When you ask us to
            delete it, we delete or anonymise your personal data without undue delay, except records the law requires us
            to keep. A report you make about someone, with any reason you give, is read by our team and kept for
            safety even if you unblock them or delete your account. Records on the blockchain cannot be erased by anyone.
          </p>
          <p>
            <strong className="text-ink">Your rights.</strong> You can ask us to confirm what we hold about you, give you
            a copy, correct it, delete it, restrict how it is used or move it elsewhere. You can object to how we use it
            and withdraw any consent. Category suggestions and advice are automatic, and decide nothing about you: you
            can ignore or change them.
          </p>
          <p>
            <strong className="text-ink">Complaints.</strong> Tell us first and we will try to put it right. You can also
            complain to the Nigeria Data Protection Commission.
          </p>
          <p>
            <strong className="text-ink">Deleting your account.</strong> Go to Settings, then Delete account. Money has
            to be moved out and anything shared with others settled first. Your profile and private records are removed;
            payments other people also see stay, without your name.
          </p>
          <p>
            <strong className="text-ink">Children.</strong> Under 18s need a parent or guardian&apos;s consent. A parent or
            guardian can ask us to see or delete their child&apos;s data.
          </p>
          <p>
            To use any of these rights, email{" "}
            <a href="mailto:kobialtd@gmail.com" className="font-semibold text-accent hover:underline">
              kobialtd@gmail.com
            </a>{" "}
            or message us on{" "}
            <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
              Telegram
            </a>
            .
          </p>
        </Sec>

        <Sec n={10} title="Risks and no guarantees">
          <p>
            Coven is provided as it is. Crypto carries risk: values and networks change, and software can have bugs. Coven&apos;s
            smart contracts cannot be changed once deployed and have not had an independent security audit. Only use
            amounts you can afford to lose.
          </p>
          <p>
            To the extent the law allows, Coven and the people who build it are not liable for losses that come from
            sending to the wrong person, losing your PIN or device, network or partner outages, or bugs.
          </p>
        </Sec>

        <Sec n={11} title="Changes and contact">
          <p>
            We may update these terms as Coven changes. The date above shows the latest version, and continuing to use
            Coven after a change means you accept it. Questions or problems: our{" "}
            <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
              Telegram group
            </a>{" "}
            is the fastest way to reach us.
          </p>
        </Sec>
      </main>
    </div>
  );
}
