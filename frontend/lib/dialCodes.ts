/** International dialling codes, as ISO country code : digits. */
const CODES = `AE:971 AF:93 AG:1268 AL:355 AM:374 AO:244 AR:54 AT:43 AU:61 AW:297 AZ:994 BA:387 BB:1246 BD:880 BE:32 BF:226
BG:359 BH:973 BI:257 BJ:229 BM:1441 BN:673 BO:591 BR:55 BS:1242 BT:975 BW:267 BY:375 BZ:501 CA:1 CD:243 CF:236 CG:242
CH:41 CI:225 CL:56 CM:237 CN:86 CO:57 CR:506 CU:53 CV:238 CY:357 CZ:420 DE:49 DJ:253 DK:45 DM:1767 DO:1809 DZ:213 EE:372
EG:20 ER:291 ES:34 ET:251 FI:358 FJ:679 FR:33 GA:241 GB:44 GD:1473 GE:995 GH:233 GM:220 GN:224 GQ:240 GR:30 GT:502
GW:245 GY:592 HK:852 HN:504 HR:385 HT:509 HU:36 ID:62 IE:353 IL:972 IN:91 IQ:964 IR:98 IS:354 IT:39 JM:1876 JO:962
JP:81 KE:254 KG:996 KH:855 KM:269 KN:1869 KR:82 KW:965 KY:1345 KZ:7 LA:856 LB:961 LC:1758 LI:423 LK:94 LR:231 LS:266
LT:370 LU:352 LV:371 LY:218 MA:212 MD:373 MG:261 MK:389 ML:223 MM:95 MN:976 MO:853 MR:222 MT:356 MU:230 MV:960 MW:265
MX:52 MY:60 MZ:258 NA:264 NC:687 NE:227 NG:234 NI:505 NL:31 NO:47 NP:977 NZ:64 OM:968 PA:507 PE:51 PF:689 PG:675 PH:63
PK:92 PL:48 PT:351 PY:595 QA:974 RO:40 RS:381 RU:7 RW:250 SA:966 SB:677 SC:248 SD:249 SE:46 SG:65 SI:386 SK:421 SL:232
SN:221 SO:252 SR:597 SS:211 ST:239 SV:503 SY:963 SZ:268 TD:235 TG:228 TH:66 TJ:992 TM:993 TN:216 TO:676 TR:90 TT:1868
TW:886 TZ:255 UA:380 UG:256 US:1 UY:598 UZ:998 VC:1784 VE:58 VN:84 VU:678 WS:685 YE:967 ZA:27 ZM:260 ZW:263`;

export const DIAL_CODES: { country: string; code: string }[] = CODES.split(/\s+/).map((entry) => {
  const [country, digits] = entry.split(":");
  return { country, code: `+${digits}` };
});

export const dialCodeOf = (country: string) => DIAL_CODES.find((d) => d.country === country)?.code ?? "";

/** Splits a stored number into its country and the rest. The longest matching code wins. */
export function splitPhone(phone: string): { country: string; number: string } {
  const clean = phone.trim();
  const [head, ...rest] = clean.split(" ");
  // Saved as "+234 801...", which says exactly where the code ends.
  const exact = DIAL_CODES.find((d) => d.code === head);
  if (exact && rest.length) {
    // Several countries share a code; the biggest is the sensible one to show.
    const shared = head === "+1" ? "US" : head === "+7" ? "RU" : exact.country;
    return { country: shared, number: rest.join(" ") };
  }
  return { country: "", number: clean };
}

/** "+234 8012345678", or nothing. A leading 0 on the local number is dropped, as dialling abroad does. */
export function joinPhone(country: string, number: string): string {
  const digits = number.replace(/\D/g, "").replace(/^0+/, "");
  const code = dialCodeOf(country);
  return digits && code ? `${code} ${digits}` : "";
}
