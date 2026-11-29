import type { Panel, Species } from "./catalog";

/**
 * Kit codes are printed on the tube/QR label, e.g. `FFEC-002-946`:
 *
 *   F    FEC   -  002  -  946
 *   │    │        └───┬────┘
 *   │    │            └─ 6-digit serial, split 3-3 (002946)
 *   │    └─ panel: FEC | RES | ORA
 *   └─ species: C (canine) | F (feline)
 *
 * The serial is a counter per species and test, not a lot number. The old app
 * used serials from 000001 up (about 30,000 printed); the new app starts at
 * 500000 (`CFEC-500-000`) so the two never hand out the same code.
 */

const SPECIES_CODE: Record<Species, string> = { dog: "C", cat: "F" };
const PANEL_CODE: Record<Panel, string> = { fecal: "FEC", respiratory: "RES", oral: "ORA" };

const SPECIES_BY_CODE = Object.fromEntries(
  Object.entries(SPECIES_CODE).map(([k, v]) => [v, k as Species]),
) as Record<string, Species>;
const PANEL_BY_CODE = Object.fromEntries(
  Object.entries(PANEL_CODE).map(([k, v]) => [v, k as Panel]),
) as Record<string, Panel>;

export const KIT_CODE_PATTERN = /^([CF])(FEC|RES|ORA)-(\d{3})-(\d{3})$/;

export interface ParsedKitCode {
  code: string;
  species: Species;
  panel: Panel;
  lot: string;
  serial: string;
}

/**
 * Normalise scanner / hand-typed input: trims, upper-cases, and converts the
 * unicode dashes and spaces some barcode scanners and keyboards emit.
 * `ffec 002 946` → `FFEC-002-946`.
 */
export function normalizeKitCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[‐-―−_\s]+/g, "-")
    .replace(/-+/g, "-");
}

/** Returns the parsed code, or `null` when the input is not a valid kit code. */
export function parseKitCode(input: string): ParsedKitCode | null {
  const code = normalizeKitCode(input);
  const match = KIT_CODE_PATTERN.exec(code);
  if (!match) return null;
  const [, s, p, lot, serial] = match as unknown as [string, string, string, string, string];
  const species = SPECIES_BY_CODE[s];
  const panel = PANEL_BY_CODE[p];
  if (!species || !panel) return null;
  return { code, species, panel, lot, serial };
}

export function formatKitCode(species: Species, panel: Panel, lot: number, serial: number): string {
  const pad = (n: number) => String(n).padStart(3, "0");
  return `${SPECIES_CODE[species]}${PANEL_CODE[panel]}-${pad(lot)}-${pad(serial)}`;
}

/** Formats a 6-digit serial from the generator: `formatKitSerial("dog", "fecal", 500012)` → `CFEC-500-012`. */
export function formatKitSerial(species: Species, panel: Panel, serial: number): string {
  if (!Number.isInteger(serial) || serial < 0 || serial > 999_999) throw new RangeError(`Kit serial out of range: ${serial}`);
  const six = String(serial).padStart(6, "0");
  return `${SPECIES_CODE[species]}${PANEL_CODE[panel]}-${six.slice(0, 3)}-${six.slice(3)}`;
}

/** The 4-letter prefix for a species and test, e.g. `CFEC`. */
export function kitCodePrefix(species: Species, panel: Panel): string {
  return `${SPECIES_CODE[species]}${PANEL_CODE[panel]}`;
}

/**
 * What a kit's QR code encodes. Same path as the ~29,600 tubes the old app
 * printed (`/activate?kit_id=…`), so every tube in circulation follows one
 * format; the portal redirects it to `/register?kit=…`.
 */
export function kitQrUrl(code: string, portalBaseUrl: string): string {
  return `${portalBaseUrl.replace(/\/+$/, "")}/activate?kit_id=${encodeURIComponent(code)}`;
}

/** Query parameters a kit QR may carry the ID in, most specific first. `kit_id` is what every printed tube uses. */
const QR_KIT_PARAMS = ["kit_id", "kit", "code"];

/**
 * The kit ID inside whatever a scanned QR code contains: the tube link
 * (`…/activate?kit_id=CFEC-500-000`, see `kitQrUrl`), a portal register link
 * (`/register?kit=…`) or a bare ID. Prefers a value shaped like a kit ID, so a
 * link never yields a path word such as "activate". Falls back to the raw
 * text so the form can say it isn't a kit ID.
 */
export function kitCodeFromQr(raw: string): string {
  const text = raw.trim();
  // Only links get unpacked; anything else is taken as typed. Parsed by hand
  // because this package stays free of DOM and Node globals like URL.
  const link = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*([^?#]*)(?:\?([^#]*))?/i.exec(text);
  if (!link) return text;
  const decode = (v: string) => {
    try {
      return decodeURIComponent(v.replace(/\+/g, " "));
    } catch {
      return v;
    }
  };
  const params = (link[2] ?? "")
    .split("&")
    .filter(Boolean)
    .map((pair): [string, string] => {
      const i = pair.indexOf("=");
      return i < 0 ? [decode(pair), ""] : [decode(pair.slice(0, i)), decode(pair.slice(i + 1))];
    });
  const param = (k: string) => params.find(([key]) => key === k)?.[1] || null;
  const candidates = [
    ...QR_KIT_PARAMS.map(param),
    ...params.map(([, v]) => v),
    ...(link[1] ?? "").split("/").map(decode),
  ].filter((v): v is string => Boolean(v));
  return candidates.find((v) => parseKitCode(v)) ?? QR_KIT_PARAMS.map(param).find(Boolean) ?? text;
}
