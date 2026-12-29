import type { W3SSdk } from "@circle-fin/w3s-pw-web-sdk";

/**
 * Dresses Circle's PIN screen in the theme on screen. The screen itself, and the keyboard it brings
 * up, stay Circle's: they sit in a frame this app cannot reach, which is what keeps the PIN private.
 */
export function themePinScreen(sdk: W3SSdk) {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string) => styles.getPropertyValue(`--color-${name}`).trim() || undefined;
  const [bg, raised, ink, soft, mute, line, accent, hover, neg, pos] = [
    "surface", "surface-2", "ink", "ink-soft", "ink-mute", "line", "accent", "accent-hover", "neg", "pos",
  ].map(read);
  const onAccent = styles.getPropertyValue("--on-accent").trim() || "#ffffff";

  sdk.setThemeColor({
    bg,
    divider: line,
    error: neg,
    success: pos,
    textMain: ink,
    textMain2: ink,
    textAuxiliary: soft,
    textAuxiliary2: mute,
    textSummary: soft,
    textSummaryHighlight: ink,
    textPlaceholder: mute,
    textInteractive: accent,
    textDetailToggle: accent,
    inputBg: raised,
    inputBorderFocused: accent,
    pinDotBase: raised,
    pinDotBaseBorder: line,
    pinDotActivated: accent,
    enteredPinText: ink,
    mainBtnBg: accent,
    mainBtnText: onAccent,
    mainBtnBgOnHover: hover,
    mainBtnTextOnHover: onAccent,
    plainBtnText: accent,
    plainBtnTextOnHover: hover,
    secondBtnText: accent,
    secondBtnBorder: line,
  });
}
