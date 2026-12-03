import { cookies } from "next/headers";
import { can, getAcquisitionReport, getAdConnections, type AcquisitionReport, type AdConnections } from "@petwealth/api";
import { formatCents } from "@petwealth/domain";
import { buttonClasses, cn } from "@petwealth/ui";
import { Card, CardTitle, Empty, Eyebrow, NoWrap, Section, StatLabel, StatTile, Swatch } from "@/components/report-ui";
import { requireStaff } from "@/lib/auth";
import { FLASH_COOKIE } from "@/lib/google-ads-oauth";
import { MonthPicker } from "../reports/report-controls";
import { BackfillButton, DisconnectGoogleButton, GoogleAccountPicker, RefreshAccountsButton } from "./ad-accounts";

export const metadata = { title: "Acquisition" };
// "Pull the last 90 days" runs as a server action on this page and can take a while.
export const maxDuration = 300;

// ── Formatting ─────────────────────────────────────────────────────────
const num = (v: number) => v.toLocaleString("en-US");
const money = (cents: number) => formatCents(Math.round(cents / 100) * 100).replace(/\.00$/, "");
const moneyOrDash = (cents: number | null) => (cents == null ? "–" : money(cents));
const moneyShort = (cents: number) => (cents >= 100_000 ? `$${(cents / 100_000).toFixed(1)}k` : money(cents));
const pctOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);
const etTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

const PLATFORM_DOT = { google: "bg-pw-blue", meta: "bg-[#9C7BE6]" } as const;

export default async function AcquisitionPage({ searchParams }: PageProps<"/acquisition">) {
  const staff = await requireStaff("acquisition.view");
  const sp = await searchParams;
  const [r, conn] = await Promise.all([
    getAcquisitionReport(staff, { month: typeof sp.month === "string" ? sp.month : undefined }),
    getAdConnections(staff),
  ]);
  const canManage = can(staff, "acquisition.manage");
  const outcome = sp.google === "connected" || sp.google === "error" ? sp.google : null;
  const flash = outcome ? (await cookies()).get(FLASH_COOKIE)?.value : undefined;

  return (
    <div className="rounded-[20px] border border-pw-line bg-pw-stone text-pw-slate tabular-nums">
      <Header r={r} />
      <div className="flex flex-col gap-[46px] px-5 pt-10 pb-14 sm:px-10">
        <section id="overview" className="flex scroll-mt-6 sm:scroll-mt-48 flex-wrap items-end gap-7">
          <div className="min-w-0 flex-[999_1_440px]">
            <Eyebrow className="mb-3.5">ACQUISITION · {r.period.label.toUpperCase()}</Eyebrow>
            <Headline r={r} />
            <Summary r={r} />
          </div>
          <div className="grid flex-[1_1_400px] grid-cols-2 gap-3">
            <StatTile label="AD SPEND" value={money(r.kpis.spendCents.value)} change={r.kpis.spendCents.changePct} vs={r.period.prevLabel} />
            <StatTile label="NEW CUSTOMERS" value={num(r.kpis.newCustomers.value)} change={r.kpis.newCustomers.changePct} vs={r.period.prevLabel} />
            <StatTile
              label="BLENDED CAC"
              value={moneyOrDash(r.kpis.blendedCacCents.value)}
              change={r.kpis.blendedCacCents.changePct}
              vs={r.period.prevLabel}
              goodWhen="down"
            />
            <StatTile
              label="MER"
              value={r.kpis.mer == null ? "–" : `${r.kpis.mer.toFixed(2)}x`}
              note={`${money(r.kpis.revenueCents)} Shopify revenue`}
            />
          </div>
        </section>

        {outcome ? <ConnectOutcome outcome={outcome} message={flash} conn={conn} /> : null}
        {!r.connected && !outcome ? <NotConnected r={r} canManage={canManage} /> : null}

        <Section
          id="channels"
          title="Paid channels"
          sub="Spend from each platform against the new customers whose first visit came from it, by our own count from Shopify. What the platform claims for itself sits beside it; the two rarely match."
        >
          <Channels r={r} />
        </Section>

        <Section id="daily" title="Day by day" sub="Ad spend per day, with the new customers who placed a first order that day. Today fills in as the hourly sync runs.">
          <Daily r={r} />
        </Section>

        <Section
          id="campaigns"
          title="Campaigns"
          sub="Top campaigns by spend. Purchases and revenue here are what each platform reports about itself, before any check against Shopify."
        >
          <Campaigns r={r} />
        </Section>

        <Section id="accounts" title="Ad accounts" sub="Where the spend comes from. Google Ads connects with a Google sign-in; the hourly sync reads the accounts picked here.">
          <AdAccounts r={r} conn={conn} canManage={canManage} />
        </Section>

        <Footer r={r} />
      </div>
    </div>
  );
}

// ── Header ─────────────────────────────────────────────────────────────
const TABS = [
  ["overview", "Overview"],
  ["channels", "Paid channels"],
  ["daily", "Day by day"],
  ["campaigns", "Campaigns"],
  ["accounts", "Ad accounts"],
] as const;

function Header({ r }: { r: AcquisitionReport }) {
  return (
    <header className="z-[5] rounded-t-[20px] border-b border-pw-line bg-pw-stone/95 px-5 pt-5 backdrop-blur sm:sticky sm:top-16 sm:px-10">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <span className="text-sm font-semibold text-pw-ink-2">Reports · Acquisition</span>
        <MonthPicker value={r.period.month} months={r.months} />
      </div>
      <nav aria-label="Report sections" className="mt-3 flex gap-6 overflow-x-auto [scrollbar-width:none]">
        {TABS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="shrink-0 border-b-2 border-transparent pt-2.5 pb-3 text-sm font-medium text-pw-ink-2 hover:border-pw-teal hover:text-pw-slate">
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}

function Headline({ r }: { r: AcquisitionReport }) {
  const when = r.period.isPartial ? "this month." : `in ${r.period.monthLabel.split(" ")[0]}.`;
  const cac = r.kpis.blendedCacCents.value;
  return (
    <h1 className="font-display text-[clamp(36px,5.25vw,56px)] leading-[1.04] font-normal tracking-[-0.03em]">
      {cac != null ? (
        <>
          {money(cac)} to win each new customer <span className="text-pw-teal">{when}</span>
        </>
      ) : (
        <>
          {num(r.kpis.newCustomers.value)} new {r.kpis.newCustomers.value === 1 ? "customer" : "customers"} <span className="text-pw-teal">{when}</span>
        </>
      )}
    </h1>
  );
}

function Summary({ r }: { r: AcquisitionReport }) {
  const parts: string[] = [];
  const paid = r.channels.reduce((a, c) => a + c.attributedCustomers, 0);
  const n = r.kpis.newCustomers.value;
  if (r.kpis.spendCents.value) {
    parts.push(
      n === 0
        ? `${money(r.kpis.spendCents.value)} in ads and no new customers yet.`
        : n === 1
          ? `${money(r.kpis.spendCents.value)} in ads and 1 new customer, ${paid ? "traced to a paid click" : "not traced to a paid click"}.`
          : `${money(r.kpis.spendCents.value)} in ads and ${num(n)} new customers, ${num(paid)} of them traced to a paid click.`,
    );
  } else {
    parts.push("No ad spend recorded for this period yet.");
  }
  if (r.kpis.firstOrderAovCents != null) parts.push(`A first order averages ${money(r.kpis.firstOrderAovCents)}.`);
  if (r.period.isPartial) {
    parts.push(
      `Today so far: ${money(r.today.spendCents)} spent, ${num(r.today.newCustomers)} new ${r.today.newCustomers === 1 ? "customer" : "customers"}.`,
    );
  }
  return <p className="mt-4 max-w-[560px] text-[15px] leading-relaxed text-pw-ink-2">{parts.join(" ")}</p>;
}

// ── Not connected ──────────────────────────────────────────────────────
function NotConnected({ r, canManage }: { r: AcquisitionReport; canManage: boolean }) {
  const failing = r.sync.filter((p) => p.lastError);
  return (
    <Card className="border-pw-warn/60 bg-[#FBF3E1]">
      <CardTitle>Ad spend is not connected yet</CardTitle>
      <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-pw-ink-2">
        New customers and revenue already come from Shopify. Spend, CAC and MER fill in once an ad account is connected.{" "}
        {canManage ? (
          <a href="#accounts" className="font-semibold text-pw-teal underline underline-offset-2">
            Connect one under Ad accounts.
          </a>
        ) : (
          "Ask a manager to connect one under Ad accounts."
        )}
      </p>
      {failing.length ? (
        <ul className="mt-3 flex flex-col gap-1.5 text-[13px]">
          {failing.map((p) => (
            <li key={p.platform}>
              <strong>{p.label}:</strong> <span className="text-pw-ink-2">{p.lastError}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function ConnectOutcome({ outcome, message, conn }: { outcome: "connected" | "error"; message?: string; conn: AdConnections }) {
  const c = conn.google.connection;
  if (outcome === "connected" && c) {
    const picked = c.selected.length;
    return (
      <Card className="border-pw-good/40">
        <CardTitle>Google Ads connected</CardTitle>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-pw-ink-2">
          {picked
            ? `Signed in as ${c.accountEmail ?? "your Google account"}. The last 90 days are syncing now and the page fills in within a minute or two.`
            : `Signed in as ${c.accountEmail ?? "your Google account"}. Pick the accounts to sync under Ad accounts and the last 90 days will pull in.`}
        </p>
      </Card>
    );
  }
  return (
    <Card className="border-pw-bad/40">
      <CardTitle>Google Ads didn't connect</CardTitle>
      <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-pw-ink-2">{message ?? "Something went wrong signing in. Try again."}</p>
    </Card>
  );
}

// ── Ad accounts ────────────────────────────────────────────────────────
const NEEDS_RECONNECT = /invalid_grant|unauthorized_client|OAuth refresh failed/i;

function AdAccounts({ r, conn, canManage }: { r: AcquisitionReport; conn: AdConnections; canManage: boolean }) {
  const g = conn.google;
  const c = g.connection;
  const gSync = r.sync.find((p) => p.platform === "google");
  const mSync = r.sync.find((p) => p.platform === "meta");
  const reconnect = !!c && !!gSync?.lastError && NEEDS_RECONNECT.test(gSync.lastError);
  const connectLink = (label: string, variant: "primary" | "secondary" = "primary") => (
    <a href="/api/integrations/google-ads/connect" className={buttonClasses(variant, "sm", "inline-flex items-center")}>
      {label}
    </a>
  );

  return (
    <div className="flex flex-wrap gap-4">
      <Card className="min-w-0 flex-[2_1_480px]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="flex items-center gap-2">
              <span aria-hidden className={cn("size-2 rounded-full", PLATFORM_DOT.google)} />
              <CardTitle>Google Ads</CardTitle>
            </span>
            <p className="mt-1.5 text-[13px] text-pw-ink-2">
              {c
                ? `Connected as ${c.accountEmail ?? "a Google account"}${c.connectedBy && c.connectedBy !== c.accountEmail ? ` by ${c.connectedBy}` : ""} on ${etTime(new Date(c.connectedAt).toISOString())} ET`
                : "Not connected"}
            </p>
          </div>
          {canManage && c ? <DisconnectGoogleButton /> : null}
        </div>

        {reconnect ? (
          <div className="mt-4 rounded-xl border border-pw-bad/30 bg-white p-3.5 text-[13px]">
            <p className="font-semibold">Google stopped accepting this sign-in.</p>
            <p className="mt-1 text-pw-ink-2">{gSync?.lastError}</p>
            {canManage ? <div className="mt-3">{connectLink("Reconnect Google Ads")}</div> : null}
          </div>
        ) : gSync?.lastError && c ? (
          <p className="mt-4 text-[13px] text-pw-ink-2">
            <strong className="text-pw-slate">Last sync failed:</strong> {gSync.lastError}
          </p>
        ) : null}

        {!c ? (
          <div className="mt-4 flex flex-col gap-3 text-[13px] text-pw-ink-2">
            <p className="max-w-xl leading-relaxed">
              Sign in with a Google account that can see the Petwealth ad account. You&apos;ll pick which accounts to sync next. Nothing to copy or paste.
            </p>
            {!canManage ? (
              <p>Ask a manager to connect it.</p>
            ) : g.missing.length ? (
              <p>
                Sign-in isn&apos;t set up on this deployment yet. Missing in Vercel: <span className="font-mono text-xs">{g.missing.join(", ")}</span>
              </p>
            ) : (
              <div>{connectLink("Connect Google Ads")}</div>
            )}
          </div>
        ) : canManage ? (
          <div className="mt-5 flex flex-col gap-4">
            {c.available.length ? (
              <GoogleAccountPicker available={c.available} selected={c.selected} />
            ) : (
              <p className="text-[13px] text-pw-ink-2">
                This sign-in can&apos;t see any Google Ads accounts. Ask an account admin to invite {c.accountEmail ?? "it"}, then check again.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-pw-line-2 pt-4">
              <RefreshAccountsButton />
              {connectLink("Sign in with a different account", "secondary")}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-[13px] text-pw-ink-2">
            Syncing {c.selected.length ? c.selected.map((a) => a.name).join(", ") : "no accounts yet"}.
          </p>
        )}
      </Card>

      <Card className="min-w-0 flex-[1_1_280px]">
        <span className="flex items-center gap-2">
          <span aria-hidden className={cn("size-2 rounded-full", PLATFORM_DOT.meta)} />
          <CardTitle>Meta Ads</CardTitle>
        </span>
        <p className="mt-1.5 text-[13px] text-pw-ink-2">
          {conn.meta.configured ? "Connected with a system user token set in Vercel." : "Not connected. Needs META_ADS_ACCESS_TOKEN and META_ADS_ACCOUNT_IDS in Vercel."}
        </p>
        {mSync?.lastSuccessAt ? <p className="mt-3 text-[13px] text-pw-ink-2">Last synced {etTime(mSync.lastSuccessAt)} ET</p> : null}
        {mSync?.lastError ? (
          <p className="mt-3 text-[13px] text-pw-ink-2">
            <strong className="text-pw-slate">Last sync failed:</strong> {mSync.lastError}
          </p>
        ) : null}
      </Card>
      {canManage && (c?.selected.length || conn.meta.configured) ? (
        <div className="basis-full">
          <BackfillButton />
        </div>
      ) : null}
    </div>
  );
}

// ── Paid channels ──────────────────────────────────────────────────────
function Channels({ r }: { r: AcquisitionReport }) {
  return (
    <div className="flex flex-wrap gap-4">
      <Card className="min-w-0 flex-[2_1_560px] overflow-x-auto">
        <table className="w-full min-w-[620px] text-[13px]">
          <thead>
            <tr className="text-left">
              <th className="pb-2.5 font-normal"><StatLabel>CHANNEL</StatLabel></th>
              <th className="pb-2.5 text-right font-normal"><StatLabel>SPEND</StatLabel></th>
              <th className="pb-2.5 pl-4 text-right font-normal"><StatLabel>NEW CUSTOMERS</StatLabel></th>
              <th className="pb-2.5 pl-4 text-right font-normal"><StatLabel>CAC</StatLabel></th>
              <th className="border-l border-pw-line-2 pb-2.5 pl-4 text-right font-normal"><StatLabel>PLATFORM PURCHASES</StatLabel></th>
              <th className="pb-2.5 pl-4 text-right font-normal"><StatLabel>PLATFORM CPA</StatLabel></th>
            </tr>
          </thead>
          <tbody>
            {r.channels.map((c) => (
              <tr key={c.platform} className="border-t border-pw-line-2">
                <td className="py-3">
                  <span className="flex items-center gap-2 font-semibold">
                    <span aria-hidden className={cn("size-2 rounded-full", PLATFORM_DOT[c.platform])} />
                    {c.label}
                  </span>
                </td>
                <td className="py-3 text-right font-semibold">{money(c.spendCents)}</td>
                <td className="py-3 pl-4 text-right">{num(c.attributedCustomers)}</td>
                <td className="py-3 pl-4 text-right font-semibold">{moneyOrDash(c.cacCents)}</td>
                <td className="border-l border-pw-line-2 py-3 pl-4 text-right text-pw-ink-2">{c.platformConversions ? num(c.platformConversions) : "–"}</td>
                <td className="py-3 pl-4 text-right text-pw-ink-2">{moneyOrDash(c.platformCpaCents)}</td>
              </tr>
            ))}
            <tr className="border-t border-pw-line">
              <td className="pt-3 font-semibold">All channels</td>
              <td className="pt-3 text-right font-semibold">{money(r.kpis.spendCents.value)}</td>
              <td className="pt-3 pl-4 text-right">{num(r.kpis.newCustomers.value)}</td>
              <td className="pt-3 pl-4 text-right font-semibold">{moneyOrDash(r.kpis.blendedCacCents.value)}</td>
              <td className="border-l border-pw-line-2 pt-3 pl-4 text-right text-pw-ink-3" colSpan={2}>
                Blended: all spend over all new customers
              </td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card className="min-w-0 flex-[1_1_300px]">
        <CardTitle>Where new customers came from</CardTitle>
        {r.mix.length ? (
          <>
            <ul className="mt-3.5 flex flex-col gap-3">
              {r.mix.map((m) => (
                <li key={m.channel}>
                  <div className="flex justify-between gap-3 text-[13px]">
                    <span className={cn("font-semibold", m.channel === "unknown" && "text-pw-ink-3")}>{m.label}</span>
                    <span className="text-pw-ink-2">
                      {num(m.n)} · {m.sharePct}%
                    </span>
                  </div>
                  <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-pw-stone-2">
                    <div className={cn("h-full rounded-full", m.channel === "unknown" ? "bg-pw-line" : "bg-pw-grad")} style={{ width: `${m.sharePct}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-pw-line-2 pt-3 text-xs leading-relaxed text-pw-ink-2">
              First visit recorded for {r.attribution.coveragePct ?? 0}% of new customers. Orders from before landing pages were saved show as not recorded.
            </p>
          </>
        ) : (
          <Empty>No new customers{r.period.isPartial ? " yet" : ""}.</Empty>
        )}
      </Card>
    </div>
  );
}

// ── Day by day ─────────────────────────────────────────────────────────
function Daily({ r }: { r: AcquisitionReport }) {
  const maxSpend = Math.max(1, ...r.days.map((d) => d.spendCents));
  const cols = { gridTemplateColumns: `repeat(${r.days.length}, minmax(0, 1fr))` };
  const top = r.days.reduce((a, d) => (d.spendCents > a.spendCents ? d : a), r.days[0]!);
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2.5">
        <CardTitle>Spend and new customers</CardTitle>
        <div className="flex gap-4 text-xs text-pw-ink-2">
          <Swatch className="bg-pw-grad" label="Ad spend" />
          <Swatch className="bg-pw-slate" label="New customers (number above each day)" />
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[440px]">
          <div className="grid items-end gap-1 border-b border-pw-line sm:gap-1.5" style={cols}>
            {r.days.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-1" title={`${d.date}: ${money(d.spendCents)} spend, ${d.newCustomers} new customers`}>
                <span className="text-[10.5px] font-bold">{d.newCustomers || ""}</span>
                <div aria-hidden className="flex h-[150px] w-full items-end">
                  <div
                    className={cn("w-full rounded-t-[5px] bg-pw-grad-up", d.isToday && "opacity-60")}
                    style={{ height: `${Math.max(pctOf(d.spendCents, maxSpend), d.spendCents ? 2 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1.5 grid gap-1 sm:gap-1.5" style={cols}>
            {r.days.map((d) => (
              <span key={d.date} className={cn("text-center text-[10.5px] text-pw-ink-3", d.isToday && "font-bold text-pw-slate")}>
                {d.day}
              </span>
            ))}
          </div>
        </div>
      </div>
      {top?.spendCents ? (
        <p className="mt-3 text-xs text-pw-ink-2">
          Highest spend:{" "}
          <NoWrap>
            {r.period.monthLabel.split(" ")[0]} {top.day}, {moneyShort(top.spendCents)}
          </NoWrap>
          {r.period.isPartial ? " · today is lighter while the day is still running" : ""}
        </p>
      ) : null}
    </Card>
  );
}

// ── Campaigns ──────────────────────────────────────────────────────────
function Campaigns({ r }: { r: AcquisitionReport }) {
  if (!r.campaigns.length) return <Card><Empty>No campaign spend in {r.period.label}{r.period.isPartial ? " yet" : ""}.</Empty></Card>;
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-[13px]">
        <thead>
          <tr className="text-left">
            <th className="pb-2.5 font-normal"><StatLabel>CAMPAIGN</StatLabel></th>
            <th className="pb-2.5 text-right font-normal"><StatLabel>SPEND</StatLabel></th>
            <th className="pb-2.5 pl-4 text-right font-normal"><StatLabel>CLICKS</StatLabel></th>
            <th className="pb-2.5 pl-4 text-right font-normal"><StatLabel>PLATFORM PURCHASES</StatLabel></th>
            <th className="pb-2.5 pl-4 text-right font-normal"><StatLabel>PLATFORM CPA</StatLabel></th>
            <th className="pb-2.5 pl-4 text-right font-normal"><StatLabel>PLATFORM REVENUE</StatLabel></th>
          </tr>
        </thead>
        <tbody>
          {r.campaigns.map((c) => (
            <tr key={`${c.platform}-${c.campaignId}`} className="border-t border-pw-line-2">
              <td className="max-w-[320px] py-2.5">
                <span className="flex items-center gap-2">
                  <span aria-hidden className={cn("size-2 shrink-0 rounded-full", PLATFORM_DOT[c.platform])} />
                  <span className="truncate font-semibold" title={c.name}>
                    {c.name}
                  </span>
                </span>
                <span className="ml-4 text-xs text-pw-ink-3">{c.platformLabel}</span>
              </td>
              <td className="py-2.5 text-right font-semibold">{money(c.spendCents)}</td>
              <td className="py-2.5 pl-4 text-right">{num(c.clicks)}</td>
              <td className="py-2.5 pl-4 text-right text-pw-ink-2">{c.platformConversions ? num(c.platformConversions) : "–"}</td>
              <td className="py-2.5 pl-4 text-right text-pw-ink-2">{moneyOrDash(c.platformCpaCents)}</td>
              <td className="py-2.5 pl-4 text-right text-pw-ink-2">{c.platformValueCents ? money(c.platformValueCents) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

// ── Footer ─────────────────────────────────────────────────────────────
function Footer({ r }: { r: AcquisitionReport }) {
  return (
    <p className="text-xs leading-relaxed text-pw-ink-3">
      Spend syncs hourly
      {r.sync.map((p) => (
        <span key={p.platform}>
          {" · "}
          {p.label}: {p.lastSuccessAt ? `synced ${etTime(p.lastSuccessAt)} ET` : "not connected"}
          {p.lastError && p.lastSuccessAt ? " (last attempt failed)" : ""}
        </span>
      ))}
      {" · "}New customers are first Shopify orders, not cancelled or refunded · Days run in US Eastern time
    </p>
  );
}
