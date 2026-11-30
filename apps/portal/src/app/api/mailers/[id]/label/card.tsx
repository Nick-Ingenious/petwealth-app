import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { DROP_OFF_WITHIN_DAYS, PANEL_LABEL, type Panel } from "@petwealth/domain";

/**
 * The FedEx QR code as a branded, phone-sized card for the customer's photos:
 * what the code is for, the kits and pets in the mailer, and how to drop it
 * off, so the saved image still makes sense days later at the counter.
 */

const C = { slate: "#19242B", teal: "#0E4655", stone: "#F8F2EA", muted: "#5E6A72", line: "#E4DED5", sun: "#FDF8EC" };
const W = 1080;
const BASE_H = 1970; // fits the three-line drop-off tip
const ROW_H = 66; // one kit line
const ROW_STEP = ROW_H + 2; // plus its divider
const ROWS_IN_BASE = 1; // kits that fit before the card grows

const cwd = process.cwd();
const asset = (p: string) => readFile(join(cwd, p));
type Font = { name: string; data: Buffer; weight: 400 | 600 | 700; style: "normal" };
let fonts: Promise<Font[]> | null = null;
const loadFonts = () =>
  (fonts ??= Promise.all([
    asset("public/fonts/Creolia.otf").then((data): Font => ({ name: "Creolia", data, weight: 400, style: "normal" })),
    asset("assets/fonts/PlusJakartaSans-400.woff").then((data): Font => ({ name: "Jakarta", data, weight: 400, style: "normal" })),
    asset("assets/fonts/PlusJakartaSans-600.woff").then((data): Font => ({ name: "Jakarta", data, weight: 600, style: "normal" })),
    asset("assets/fonts/PlusJakartaSans-700.woff").then((data): Font => ({ name: "Jakarta", data, weight: 700, style: "normal" })),
  ]));

export interface CardKit {
  code: string | null;
  panel: Panel;
  petName: string | null;
}

export async function renderLabelCard({ qrPng, rmaNumber, kits }: { qrPng: Buffer; rmaNumber: string | null; kits: CardKit[] }) {
  const [fontList, logo] = await Promise.all([loadFonts(), asset("public/brand/logo-dark.svg")]);
  const height = BASE_H + Math.max(0, kits.length - ROWS_IN_BASE) * ROW_STEP;

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.stone, padding: "96px 80px 72px", fontFamily: "Jakarta", color: C.slate }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;base64,${logo.toString("base64")}`} alt="" width={400} height={64} style={{ width: 400, height: 64 }} />

        <div style={{ display: "flex", flexShrink: 0, alignItems: "center", marginTop: 64, fontSize: 26, fontWeight: 700, letterSpacing: 4, color: C.teal }}>
          <div style={{ width: 48, height: 2, background: C.teal, marginRight: 18 }} />
          FEDEX DROP-OFF CODE
        </div>
        <div style={{ display: "flex", flexShrink: 0, flexDirection: "column", marginTop: 24, fontFamily: "Creolia", fontSize: 92, lineHeight: 1.04, letterSpacing: -2.5 }}>
          <span>Show this at any</span>
          <span style={{ color: C.teal }}>FedEx counter.</span>
        </div>
        <div style={{ display: "flex", flexShrink: 0, marginTop: 28, fontSize: 36, lineHeight: 1.4, color: C.muted }}>
          They&apos;ll print the label and stick it on your mailer. No printer needed.
        </div>

        <div style={{ display: "flex", flexShrink: 0, flexDirection: "column", alignItems: "center", marginTop: 48, background: "#FFFFFF", borderRadius: 48, border: `2px solid ${C.line}`, padding: "56px 56px 44px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${qrPng.toString("base64")}`} alt="" width={600} height={600} style={{ width: 600, height: 600 }} />
          {rmaNumber ? <div style={{ display: "flex", marginTop: 28, fontSize: 34, fontWeight: 600, letterSpacing: 1 }}>RMA {rmaNumber}</div> : null}
        </div>

        {kits.length ? (
          <div style={{ display: "flex", flexShrink: 0, flexDirection: "column", marginTop: 52 }}>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: 4, color: C.teal }}>IN THIS MAILER</div>
            {kits.map((k, i) => (
              <div key={k.code ?? i} style={{ display: "flex", flexShrink: 0, alignItems: "center", height: ROW_H, borderBottom: `2px solid ${C.line}`, fontSize: 34 }}>
                <span style={{ fontWeight: 700 }}>{k.petName ?? "Your pet"}</span>
                <span style={{ marginLeft: 16, color: C.muted }}>{PANEL_LABEL[k.panel]} test</span>
                <span style={{ marginLeft: "auto", color: C.muted, letterSpacing: 1 }}>{k.code}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div style={{ display: "flex", flexShrink: 0, marginTop: 40, background: C.sun, borderRadius: 32, padding: "32px 40px", fontSize: 32, lineHeight: 1.4 }}>
          Drop off your sample within {DROP_OFF_WITHIN_DAYS} days of collection. Visit a staffed FedEx location that supports QR code scanning. FedEx drop
          boxes cannot print shipping labels.
        </div>

        <div style={{ display: "flex", marginTop: "auto", paddingTop: 40, justifyContent: "center", fontFamily: "Creolia", fontSize: 40, color: C.teal }}>Love, backed by science.</div>
      </div>
    ),
    { width: W, height, fonts: fontList },
  );
}
