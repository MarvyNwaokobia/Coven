/**
 * Display currencies for the dashboard. Shared by client and server (no imports, no I/O).
 * Balances stay in USDC; these only drive the "≈ local" estimate.
 */

export interface DisplayCurrency {
  code: string;
  symbol: string;
  name: string;
  /** ISO country codes that default to this currency. */
  countries: string[];
}

// The ones listed first, with the symbols people here write them with.
const COMMON: DisplayCurrency[] = [
  { code: "NGN", symbol: "₦", name: "Nigerian Naira", countries: ["NG"] },
  { code: "GHS", symbol: "₵", name: "Ghanaian Cedi", countries: ["GH"] },
  { code: "KES", symbol: "KSh ", name: "Kenyan Shilling", countries: ["KE"] },
  { code: "ZAR", symbol: "R", name: "South African Rand", countries: ["ZA"] },
  { code: "USD", symbol: "$", name: "US Dollar", countries: ["US"] },
];

/** Every other currency in use, as CODE:countries. Names and symbols come from the platform. */
const OTHERS = `AED:AE AFN:AF ALL:AL AMD:AM AOA:AO ARS:AR AUD:AU AWG:AW AZN:AZ BAM:BA BBD:BB BDT:BD BGN:BG BHD:BH BIF:BI BMD:BM
BND:BN BOB:BO BRL:BR BSD:BS BTN:BT BWP:BW BYN:BY BZD:BZ CAD:CA CDF:CD CHF:CH,LI CLP:CL CNY:CN COP:CO CRC:CR CUP:CU
CVE:CV CZK:CZ DJF:DJ DKK:DK DOP:DO DZD:DZ EGP:EG ERN:ER ETB:ET EUR:AT,BE,CY,DE,EE,ES,FI,FR,GR,HR,IE,IT,LT,LU,LV,MT,NL,PT,SI,SK
FJD:FJ GBP:GB GEL:GE GMD:GM GNF:GN GTQ:GT GYD:GY HKD:HK HNL:HN HTG:HT HUF:HU IDR:ID ILS:IL INR:IN IQD:IQ IRR:IR
ISK:IS JMD:JM JOD:JO JPY:JP KGS:KG KHR:KH KMF:KM KRW:KR KWD:KW KYD:KY KZT:KZ LAK:LA LBP:LB LKR:LK LRD:LR LSL:LS
LYD:LY MAD:MA MDL:MD MGA:MG MKD:MK MMK:MM MNT:MN MOP:MO MRU:MR MUR:MU MVR:MV MWK:MW MXN:MX MYR:MY MZN:MZ NAD:NA
NIO:NI NOK:NO NPR:NP NZD:NZ OMR:OM PAB:PA PEN:PE PGK:PG PHP:PH PKR:PK PLN:PL PYG:PY QAR:QA RON:RO RSD:RS RUB:RU
RWF:RW SAR:SA SBD:SB SCR:SC SDG:SD SEK:SE SGD:SG SLE:SL SOS:SO SRD:SR SSP:SS STN:ST SYP:SY SZL:SZ THB:TH TJS:TJ
TMT:TM TND:TN TOP:TO TRY:TR TTD:TT TWD:TW TZS:TZ UAH:UA UGX:UG UYU:UY UZS:UZ VES:VE VND:VN VUV:VU WST:WS
XAF:CM,CF,TD,CG,GQ,GA XCD:AG,DM,GD,KN,LC,VC XOF:BJ,BF,CI,GW,ML,NE,SN,TG XPF:PF,NC YER:YE ZMW:ZM ZWG:ZW`;

function describe(entry: string): DisplayCurrency {
  const [code, countries] = entry.split(":");
  let name = code;
  let symbol = `${code} `;
  try {
    name = new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? code;
    const found = new Intl.NumberFormat("en", { style: "currency", currency: code })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value;
    // A symbol made of letters needs a space before the figure.
    if (found) symbol = /[A-Za-z]$/.test(found) ? `${found} ` : found;
  } catch {
    // An older platform that does not know the code: show the code itself.
  }
  return { code, symbol, name, countries: countries.split(",") };
}

export const DISPLAY_CURRENCIES: DisplayCurrency[] = [
  ...COMMON,
  ...OTHERS.split(/\s+/)
    .map(describe)
    .sort((a, b) => a.name.localeCompare(b.name)),
];

export const DEFAULT_CURRENCY = "NGN";

export function getCurrency(code: string | null | undefined): DisplayCurrency | null {
  if (!code) return null;
  return DISPLAY_CURRENCIES.find((c) => c.code === code.toUpperCase()) ?? null;
}

const TIMEZONE_COUNTRY: Record<string, string> = {
  "Africa/Lagos": "NG",
  "Africa/Accra": "GH",
  "Africa/Nairobi": "KE",
  "Africa/Johannesburg": "ZA",
  "Africa/Abidjan": "CI",
  "Africa/Addis_Ababa": "ET",
  "Africa/Cairo": "EG",
  "Africa/Casablanca": "MA",
  "Africa/Dakar": "SN",
  "Africa/Dar_es_Salaam": "TZ",
  "Africa/Douala": "CM",
  "Africa/Kampala": "UG",
  "Africa/Kigali": "RW",
  "Africa/Lusaka": "ZM",
  "Africa/Monrovia": "LR",
  "Africa/Freetown": "SL",
  "Europe/London": "GB",
  "Asia/Kolkata": "IN",
  "Asia/Dubai": "AE",
};

function currencyForCountry(country: string | null | undefined): string | null {
  if (!country) return null;
  const c = country.toUpperCase();
  return DISPLAY_CURRENCIES.find((d) => d.countries.includes(c))?.code ?? null;
}

/**
 * Best guess at the viewer's local currency without asking for GPS: the device time zone follows
 * the person as they travel, the browser locale region (en-GH) is the fallback.
 */
export function detectCurrency(
  timeZone: string | undefined = safeTimeZone(),
  locales: readonly string[] = safeLocales()
): string {
  const byZone = currencyForCountry(timeZone ? TIMEZONE_COUNTRY[timeZone] : null);
  if (byZone) return byZone;
  for (const l of locales) {
    const region = l.split("-")[1];
    const byLocale = currencyForCountry(region);
    if (byLocale) return byLocale;
  }
  return DEFAULT_CURRENCY;
}

function safeTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function safeLocales(): readonly string[] {
  return typeof navigator !== "undefined" ? (navigator.languages ?? [navigator.language]) : [];
}
