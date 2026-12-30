import Image from "next/image";
import Link from "next/link";
import QRCode from "qrcode";
import Reveal from "@/components/Reveal";
import { buildPaymentURI } from "@/lib/qr";
import { SAVINGS_ON } from "@/lib/network";
import {
  CovenMark,
  SendIcon,
  RequestIcon,
  ReceiveIcon,
  BanknoteIcon,
  UserGroupIcon,
  LockIcon,
  BoltIcon,
  GlobeIcon,
  ShieldIcon,
  TargetIcon,
  ChevronRightIcon,
  CheckCircleIcon,
} from "@/components/Icons";

/* ============================================================================
   Marketing landing page.
   Server component. Motion is CSS and observer driven, interaction is hover/
   focus state, so it stays fast and works with reduced-motion.
   ========================================================================== */

const STEPS = [
  {
    n: "01",
    title: "Claim your @handle",
    body: "Sign in with Google, pick a username and set a PIN. Your wallet is set up for you, with no seed phrase to write down.",
    icon: LockIcon,
  },
  {
    n: "02",
    title: "Pay and get paid",
    body: "Send to an @username, scan a QR code, or find the person next to you. Ask for money with a request or an invoice.",
    icon: SendIcon,
  },
  {
    n: "03",
    title: "Keep it in order",
    body: "Divide your money into accounts, save a little each time you pay, and see where it went each month.",
    icon: TargetIcon,
  },
];

const FEATURES = [
  {
    icon: SendIcon,
    title: "Send by name",
    body: "Pay an @username or scan a code. Payments usually arrive in seconds, and you see any fee before you confirm.",
  },
  {
    icon: RequestIcon,
    title: "Requests and invoices",
    body: "Ask a friend or bill a customer. See who owes you, who you owe, and send a reminder.",
  },
  {
    icon: UserGroupIcon,
    title: "Circles",
    body: "Bring together friends, family or a team. Split a bill, save toward a shared goal, and approve every withdrawal together.",
  },
  {
    icon: TargetIcon,
    title: "Accounts that fill themselves",
    body: "Set money aside for what matters. Add to it on a schedule, from money coming in, or by rounding up what you pay.",
  },
  {
    icon: BoltIcon,
    title: "Your month at a glance",
    body: "Spending by category, limits that warn you, cash you log yourself, and reminders for what is due.",
  },
  {
    icon: BanknoteIcon,
    title: "Sell with Coven",
    body: "Take payments by @username or QR code and see what you earned today and this month.",
  },
  {
    icon: ShieldIcon,
    title: "Your PIN, your money",
    body: "Wallets are controlled by you through Circle. Coven never sees your PIN.",
  },
  {
    icon: CheckCircleIcon,
    title: "Look out for each other",
    body: "Warnings on risky requests, plus blocking and reporting when someone should not be asking.",
  },
  {
    icon: GlobeIcon,
    title: "Shown in your currency",
    body: "Your money is held in USDC, a digital dollar. See what it is worth in the currency you think in.",
  },
];

const SAVING_POINTS = [
  "Accounts for rent, family, emergencies or anything else",
  "Auto-add on a schedule or from money coming in",
  "Round up each payment and keep the change",
  "A statement you can download as CSV or PDF",
  // Locks and goals run on testnet only until the savings contract is audited.
  ...(SAVINGS_ON ? ["Lock money until a date, or save toward a target"] : []),
];

export default function Landing() {
  return (
    <div className="flex-1 bg-canvas text-ink">
      {/* --------------------------------------------------------- Nav bar */}
      <header className="sticky top-0 z-50 border-b border-line bg-canvas/85 backdrop-blur-lg">
        <nav className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 transition-opacity hover:opacity-70"
          >
            <CovenMark className="h-7 w-7 text-accent" />
            <span className="text-lg font-extrabold tracking-tight">Coven</span>
          </Link>

          <div className="ml-auto hidden items-center gap-1 md:flex">
            {[
              { href: "#how", label: "How it works" },
              { href: "#features", label: "Features" },
              { href: "#saving", label: "Saving" },
              { href: "/docs", label: "Docs" },
              { href: "/whitepaper", label: "Whitepaper" },
            ].map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="underline-grow rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft transition-colors duration-200 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {l.label}
              </a>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link
              href="/signup"
              className="hidden rounded-full px-4 py-2 text-sm font-semibold text-ink-soft transition-colors duration-200 hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:block"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="sheen inline-flex min-h-10 items-center rounded-full bg-brand px-4 text-sm font-semibold text-white shadow-e1 transition-[background-color,box-shadow,translate,scale] duration-200 ease-out-soft hover:-translate-y-0.5 hover:bg-brand-hover hover:shadow-e2 active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              Get started
            </Link>
          </div>
        </nav>
      </header>

      {/* ----------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="animate-drift pointer-events-none absolute -top-40 left-1/2 h-96 w-5xl max-w-[130vw] -translate-x-1/2 rounded-full bg-accent/8 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-10 lg:px-8 lg:py-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent-line bg-accent-soft px-3 py-1.5 text-xs font-bold text-accent">
              <BoltIcon className="h-3.5 w-3.5" />
              Money in USDC, a digital dollar
            </span>

            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-balance text-ink sm:text-5xl lg:text-6xl">
              Your money and your people, in{" "}
              <span className="text-accent">one place</span>.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-soft lg:text-lg">
              Coven lets you send and request money by @username, split bills,
              save alone or together, and see where it all goes, wherever your
              people are.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/signup"
                className="sheen group inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-brand px-7 text-[0.9375rem] font-semibold text-white shadow-e2 transition-[background-color,box-shadow,translate,scale] duration-200 ease-out-soft hover:-translate-y-0.5 hover:bg-brand-hover hover:shadow-e4 active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                Claim your @handle
                <ChevronRightIcon className="h-4 w-4 transition-transform duration-200 ease-out-soft group-hover:translate-x-1" />
              </Link>
              <a
                href="#how"
                className="inline-flex min-h-13 items-center justify-center rounded-full border border-line-strong bg-surface px-7 text-[0.9375rem] font-semibold text-ink shadow-e1 transition-[background-color,border-color,box-shadow,translate,scale] duration-200 ease-out-soft hover:-translate-y-0.5 hover:border-ink hover:bg-surface-2 hover:shadow-e2 active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                See how it works
              </a>
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2">
              {["Pay by @username", "No seed phrase", "Your PIN approves payments"].map((t) => (
                <li key={t} className="flex items-center gap-1.5 text-sm font-medium text-ink-soft">
                  <CheckCircleIcon className="h-4 w-4 shrink-0 text-pos" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          {/* Product preview: the actual app, not an abstract graphic. */}
          <AppPreview />
        </div>
      </section>

      {/* ------------------------------------------------ Made for people */}
      <section aria-labelledby="people-heading">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-2 lg:items-center lg:gap-14 lg:px-8 lg:py-24">
          <Reveal className="relative">
            <div className="overflow-hidden rounded-3xl border border-line shadow-e3">
              <Image
                src="/images/friends-paying.jpg"
                alt="Two friends smiling as they make a payment on their phones"
                width={1600}
                height={1200}
                sizes="(min-width: 1024px) 560px, 100vw"
                className="aspect-[4/3] h-auto w-full object-cover"
                priority
              />
            </div>
            <div className="absolute -bottom-5 left-4 flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 shadow-e3 sm:left-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-pos-soft text-pos">
                <ReceiveIcon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-xs font-bold text-ink">amara paid you</span>
                <span className="block text-[0.6875rem] text-ink-mute">dinner</span>
              </span>
              <span className="amount ml-2 text-sm font-extrabold text-pos">+$25.00</span>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">
              Made for people
            </p>
            <h2
              id="people-heading"
              className="mt-3 text-3xl font-extrabold tracking-tight text-balance lg:text-4xl"
            >
              Pay your people the way you already talk to them.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-soft">
              Rent with your flatmates, dinner after a night out, a collection for
              a friend&apos;s birthday. Coven makes the money part a quick tap
              between friends, by name, not by bank details.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                "Send to an @handle, not an account number",
                "Request money and see the moment it's paid",
                "Split a bill evenly in two taps",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5 text-sm font-medium text-ink-soft">
                  <CheckCircleIcon className="mt-px h-4.5 w-4.5 shrink-0 text-pos" />
                  {t}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* -------------------------------------------------- How it works */}
      <section id="how" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-5 py-16 lg:px-8 lg:py-24">
          <Reveal className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">
              How it works
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-balance lg:text-4xl">
              Three steps from sign-up to sorted
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-soft">
              You pay people, not wallet addresses. Your money is held in USDC
              and payments settle on the Arc network.
            </p>
          </Reveal>

          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <Reveal as="li" key={s.n} delay={i * 110}>
                  <div className="group relative h-full rounded-2xl border border-line bg-surface p-6 shadow-e1 transition-[border-color,box-shadow,translate,scale] duration-300 ease-out-soft hover:-translate-y-1.5 hover:border-accent-line hover:shadow-e3">
                    <div className="flex items-center justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand text-white transition-[background-color,translate,scale] duration-300 ease-spring group-hover:scale-110 group-hover:bg-accent">
                        <Icon className="h-5 w-5 transition-transform duration-300 ease-spring group-hover:-rotate-6" />
                      </span>
                      <span className="tnum text-2xl font-extrabold text-surface-3 transition-[color,translate,scale] duration-300 ease-out-soft group-hover:-translate-y-0.5 group-hover:text-accent-line">
                        {s.n}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-bold tracking-tight transition-colors duration-300 group-hover:text-accent">
                      {s.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft">{s.body}</p>
                  </div>
                </Reveal>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------ In person */}
      <section aria-labelledby="in-person-heading" className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-2 lg:items-center lg:gap-14 lg:px-8 lg:py-24">
          <Reveal className="lg:order-2">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">In person</p>
            <h2
              id="in-person-heading"
              className="mt-3 text-3xl font-extrabold tracking-tight text-balance lg:text-4xl"
            >
              Point, scan, paid.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-soft">
              Standing next to each other? Show your Coven QR code and let your
              friend scan it. No typing names, no reading out account numbers.
            </p>
            <ol className="mt-6 space-y-4">
              {[
                ["Open Receive", "Your personal QR code is ready to show."],
                ["Your friend scans it", "Their Coven app fills in your @handle."],
                ["They confirm with their PIN", "The money lands in your balance."],
              ].map(([title, body], i) => (
                <li key={title} className="flex gap-3.5">
                  <span className="tnum flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-ink">{title}</span>
                    <span className="block text-sm text-ink-soft">{body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Reveal>

          <Reveal delay={120} className="lg:order-1">
            <ScanIllustration />
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------- Features */}
      <section id="features" className="scroll-mt-20 border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-16 lg:px-8 lg:py-24">
          <Reveal className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Features</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-balance lg:text-4xl">
              More than sending money
            </h2>
          </Reveal>

          <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <Reveal as="li" key={f.title} delay={(i % 3) * 90}>
                  <div className="group h-full rounded-2xl border border-line bg-canvas p-6 transition-[border-color,background-color,box-shadow,translate,scale] duration-300 ease-out-soft hover:-translate-y-1.5 hover:border-accent-line hover:bg-surface hover:shadow-e2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent transition-[background-color,color,translate,scale] duration-300 ease-spring group-hover:scale-110 group-hover:bg-accent group-hover:text-white">
                      <Icon className="h-5 w-5 transition-transform duration-300 ease-spring group-hover:rotate-6" />
                    </span>
                    <h3 className="mt-4 font-bold tracking-tight transition-colors duration-300 group-hover:text-accent">
                      {f.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{f.body}</p>
                  </div>
                </Reveal>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------- Saving */}
      <section id="saving" className="scroll-mt-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-2 lg:items-center lg:px-8 lg:py-24">
          <Reveal>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Saving</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-balance lg:text-4xl">
              Give every part of your money a place.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-soft">
              Accounts divide your one balance so you can plan. Fill them
              yourself, or let Coven set money aside as it comes and goes.
            </p>
            <ul className="mt-6 space-y-3">
              {SAVING_POINTS.map((t) => (
                <li key={t} className="flex items-start gap-2.5 text-sm font-medium text-ink-soft">
                  <CheckCircleIcon className="mt-px h-4.5 w-4.5 shrink-0 text-pos" />
                  {t}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={120} className="overflow-hidden rounded-2xl border border-line shadow-e2">
            <Image
              src="/images/man-with-phone.jpg"
              alt="A hand holding a smartphone above a laptop"
              width={1400}
              height={933}
              sizes="(min-width: 1024px) 560px, 100vw"
              className="aspect-[4/3] h-auto w-full object-cover"
            />
          </Reveal>
        </div>
      </section>

      {/* -------------------------------------------------------- Cash out */}
      <section aria-labelledby="cashout-heading" className="px-5 pb-16 lg:px-8 lg:pb-24">
        <Reveal className="mx-auto max-w-6xl rounded-2xl border border-line bg-surface p-6 shadow-e1 lg:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-mute">Not open yet</p>
          <h2 id="cashout-heading" className="mt-2 text-xl font-extrabold tracking-tight">
            Cash out to your bank
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
            We are working on turning your balance into local money in your bank
            account. It is not available yet, and we have no date to promise.
          </p>
        </Reveal>
      </section>

      {/* ------------------------------------------------------ Final CTA */}
      <section className="px-5 pb-16 lg:px-8 lg:pb-24">
        <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl hero px-6 py-14 text-center shadow-e3 lg:px-8 lg:py-20">
          <div
            aria-hidden="true"
            className="animate-drift pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-accent/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="animate-drift pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-white/5 blur-3xl"
            style={{ animationDelay: "-5s" }}
          />
          <div className="relative">
            <h2 className="text-3xl font-extrabold tracking-tight text-balance text-white lg:text-4xl">
              Your @handle is still available.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/70">
              Sign in with Google, pick a username, set a PIN. You'll be able to
              receive money in under a minute.
            </p>
            <Link
              href="/signup"
              className="sheen group mt-8 inline-flex min-h-13 items-center justify-center gap-2 rounded-full hero-btn px-8 text-[0.9375rem] font-bold shadow-e2 transition-[translate,scale,box-shadow] duration-200 ease-out-soft hover:-translate-y-0.5 hover:shadow-e4 active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand"
            >
              Get started free
              <ChevronRightIcon className="h-4 w-4 transition-transform duration-200 ease-out-soft group-hover:translate-x-1" />
            </Link>
          </div>
        </Reveal>
      </section>

    </div>
  );
}

/* ------------------------------------------------------ Scan illustration */

/** Encodes a value into the SVG path data `QrGlyph` draws, done once per value. */
function buildQrGlyph(value: string) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
  const n = modules.size;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (modules.data[y * n + x]) d += `M${x} ${y}h1v1h-1z`;
    }
  }
  return { d, n };
}

/**
 * A real Coven payment QR code, drawn as one SVG path. It stays dark on white
 * in both themes, the way a QR code looks on a phone screen.
 */
function QrGlyph({ d, n, className = "" }: { d: string; n: number; className?: string }) {
  return (
    <svg
      viewBox={`-2 -2 ${n + 4} ${n + 4}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#ffffff" />
      <path d={d} fill="#0a192f" />
    </svg>
  );
}

/** One phone showing its Receive QR, a second phone scanning it. Decorative. */
function ScanIllustration() {
  const uri = buildPaymentURI({ username: "amara" });
  const qr = buildQrGlyph(uri);
  return (
    <div
      role="img"
      aria-label="One phone shows a Coven QR code for @amara while a friend's phone scans it to pay $25"
      className="relative mx-auto h-[24rem] w-full max-w-[25rem] sm:h-[27rem]"
    >
      <div
        aria-hidden="true"
        className="animate-drift pointer-events-none absolute inset-8 rounded-full bg-accent/15 blur-3xl"
      />

      {/* Receiver's phone */}
      <div className="absolute left-0 top-8 w-[11.5rem] -rotate-6 rounded-[2rem] border-[6px] border-brand bg-surface p-3.5 shadow-e4 sm:w-[13rem]">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-surface-3" />
        <p className="text-center text-[0.625rem] font-bold uppercase tracking-[0.14em] text-ink-mute">
          Receive
        </p>
        <div className="mt-2.5 flex flex-col items-center">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-sm font-extrabold text-accent">
            A
          </span>
          <span className="mt-1.5 text-sm font-bold text-ink">@amara</span>
        </div>
        <div className="mt-3 rounded-xl border border-line bg-white p-2">
          <QrGlyph {...qr} className="h-auto w-full" />
        </div>
        <p className="mt-2.5 text-center text-[0.6875rem] font-medium text-ink-soft">
          Scan to pay me
        </p>
      </div>

      {/* Payer's phone, scanning */}
      <div className="absolute right-0 top-0 z-10 w-[11.5rem] rotate-[5deg] overflow-hidden rounded-[2rem] border-[6px] border-brand bg-[#0b1220] shadow-e4 sm:w-[13rem]">
        <div className="relative px-4 pb-3 pt-5">
          <p className="text-center text-[0.625rem] font-bold uppercase tracking-[0.14em] text-white/60">
            Scan to pay
          </p>
          <div className="relative mx-auto mt-3 aspect-square w-full">
            {/* Viewfinder corners */}
            {[
              "left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-lg",
              "right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-lg",
              "left-0 bottom-0 border-l-[3px] border-b-[3px] rounded-bl-lg",
              "right-0 bottom-0 border-r-[3px] border-b-[3px] rounded-br-lg",
            ].map((c) => (
              <span key={c} className={`absolute h-6 w-6 border-white ${c}`} />
            ))}
            <div className="absolute inset-4 -rotate-6 overflow-hidden rounded-md opacity-90">
              <QrGlyph {...qr} className="h-full w-full" />
            </div>
            <span className="animate-scan absolute inset-x-3 top-3 h-0.5 rounded-full bg-accent shadow-[0_0_12px_2px_rgba(79,126,245,0.8)]" />
          </div>
        </div>
        <div className="rounded-t-2xl bg-surface px-4 pb-4 pt-3">
          <p className="text-[0.6875rem] font-medium text-ink-mute">Pay @amara</p>
          <p className="amount text-xl font-extrabold tracking-tight text-ink">$25.00</p>
          <div className="mt-2.5 rounded-full bg-brand py-2 text-center text-[0.6875rem] font-bold text-white">
            Confirm with PIN
          </div>
        </div>
      </div>

      {/* Result */}
      <div className="absolute bottom-0 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface px-4 py-2.5 shadow-e3">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-pos-soft text-pos">
          <CheckCircleIcon className="h-3.5 w-3.5" />
        </span>
        <span className="text-xs font-bold text-ink">Paid @amara $25.00</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- App preview */

const PREVIEW_ROWS = [
  { name: "amara", label: "amara sent you", note: "rent split", amount: "+$120.00", positive: true },
  { name: "tunde", label: "You sent tunde", note: "lunch", amount: "−$18.50", positive: false },
  { name: "Savings", label: "Saved as you paid", note: "into Savings", amount: "$1.50", positive: false },
];

/**
 * A static rendering of the real home screen. Static on purpose, so it loads
 * instantly and tells a first-time visitor what the product is in one glance.
 */
function AppPreview() {
  return (
    <div
      className="animate-fade-up group/preview relative mx-auto w-full max-w-sm lg:max-w-none"
      style={{ animationDelay: "120ms" }}
    >
      {/* Idle float sits on an inner wrapper so it doesn't fight the entrance
          animation or the hover lift below it. */}
      <div className="animate-float rounded-3xl border border-line bg-surface p-4 shadow-e4 transition-shadow duration-300 ease-out-soft hover:shadow-[0_28px_70px_rgba(10,25,47,0.22)] sm:p-5">
        {/* Balance card */}
        <div className="relative overflow-hidden rounded-2xl hero p-5">
          <div
            aria-hidden="true"
            className="animate-drift pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-accent/30 blur-2xl"
          />
          <div className="relative">
            <p className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-white/55">
              Available balance
            </p>
            <p className="amount mt-2 text-3xl font-extrabold tracking-tight text-white">
              $1,284.50
              <span className="ml-1.5 align-middle text-xs font-semibold text-white/50">USDC</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="tnum rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[0.6875rem] font-semibold text-white/85">
                ≈ €1,180 EUR
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[0.6875rem] font-semibold text-white/85">
                <BoltIcon className="h-3 w-3" />
                Arc
              </span>
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[
            { label: "Send", icon: SendIcon },
            { label: "Request", icon: RequestIcon },
            { label: "Receive", icon: ReceiveIcon },
            { label: "Accounts", icon: BanknoteIcon },
          ].map((a) => {
            const Icon = a.icon;
            return (
              <div
                key={a.label}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-canvas py-3"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-ink">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-[0.625rem] font-bold text-ink-soft">{a.label}</span>
              </div>
            );
          })}
        </div>

        {/* Activity */}
        <div className="mt-3 overflow-hidden rounded-xl border border-line">
          {PREVIEW_ROWS.map((r, i) => (
            <div
              key={r.label}
              className={`flex items-center gap-2.5 bg-canvas px-3 py-3 ${
                i > 0 ? "border-t border-line" : ""
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold ${
                  r.positive ? "bg-pos-soft text-pos" : "bg-surface-2 text-ink-soft"
                }`}
              >
                {r.positive ? <ReceiveIcon className="h-3.5 w-3.5" /> : <SendIcon className="h-3.5 w-3.5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-ink">{r.label}</span>
                <span className="block truncate text-[0.6875rem] text-ink-mute">{r.note}</span>
              </span>
              <span
                className={`amount shrink-0 text-xs font-bold ${
                  r.positive ? "text-pos" : "text-ink"
                }`}
              >
                {r.amount}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Floating proof chip, anchoring the speed claim to the visual. */}
      <div className="absolute -bottom-4 -left-3 hidden items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 shadow-e3 sm:flex">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-pos-soft text-pos">
          <CheckCircleIcon className="h-3.5 w-3.5" />
        </span>
        <span className="text-xs font-bold text-ink">Paid by @username</span>
      </div>
    </div>
  );
}
