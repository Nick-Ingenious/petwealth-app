import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { AppError, can, getKit, listKitMessages, petChoicesFor } from "@petwealth/api";
import { CLOSABLE_STATUSES, KIT_CLOSE_REASON_META, RELEASABLE_STATUSES, allowedNextStatuses, canCompleteKit, parseKitCode, pathogenInfoFor, readableTargetName } from "@petwealth/domain";
import { Badge, buttonClasses, Card, CardBody, CardHeader, DefinitionList, KitStatusBadge, PageHeader } from "@petwealth/ui";
import { MessageList } from "@/components/message-list";
import { ShipmentStatusBadge } from "@/components/shipment-status";
import { Timeline } from "@/components/timeline";
import { CustomerReportFrame } from "@/components/customer-report-frame";
import { requireStaff } from "@/lib/auth";
import { formatDateTime, fullName, kitName, orderRef } from "@/lib/format";
import { ChangePetForm } from "./change-pet-form";
import { CloseOutForm } from "./close-out-form";
import { DeleteKitButton } from "./delete-kit-button";
import { ReplaceKitIdForm } from "./replace-kit-id-form";
import { StatusForm } from "./status-form";

const CARRIER_LABEL: Record<string, string> = { fedex: "FedEx", usps: "USPS", ups: "UPS", dhl: "DHL" };
const RESULT_STATUS = {
  pending: ["warning", "To review"],
  released: ["success", "Released"],
  rerun: ["danger", "Rerun"],
  discarded: ["neutral", "Replaced"],
} as const;
/** "PORPHYROMONAS_GINGIVALIS" → "Porphyromonas gingivalis" for targets not in the catalog. */
const fmtCq = (cq: number | null) => (cq === null ? "Undetermined" : cq.toFixed(2));
const HEALTH = { clean: ["success", "Clean"], needs_attention: ["warning", "Needs attention"], critical: ["danger", "Critical"] } as const;

export default async function KitDetail({ params }: PageProps<"/kits/[code]">) {
  const staff = await requireStaff("kits.view");
  const parsed = parseKitCode(decodeURIComponent((await params).code));
  if (!parsed) notFound();
  const kit = await getKit(staff, parsed.code).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  // Receiving is done from the scanner page; everything else needs kits.manage.
  // Closing out has its own form, so the reason is always recorded.
  // Completed comes from releasing the results, so it's only offered once they're out.
  const steps = can(staff, "kits.manage") ? allowedNextStatuses(kit.status).filter((s) => s !== "closed") : [];
  const needsRelease = steps.includes("completed") && !canCompleteKit(kit.labResults);
  const next = needsRelease ? steps.filter((s) => s !== "completed") : steps;
  const runToRelease = kit.labResults.find((r) => r.status === "pending" && r.batchId)?.batchId;
  const canRelease = can(staff, "lab_results.view") && can(staff, "lab_results.release") && RELEASABLE_STATUSES.includes(kit.status);
  const canCloseOut = can(staff, "kits.manage") && CLOSABLE_STATUSES.includes(kit.status);
  const kitLink = (k: { code: string | null }) =>
    k.code ? <Link className="font-mono text-brand-700 hover:underline" href={`/kits/${k.code}` as Route}>{k.code}</Link> : <span className="text-ink-muted">Kit without an ID yet</span>;
  const released = kit.labResults.some((r) => r.status === "released");
  // Freeing the kit ID is for test or mistaken registrations; never once the lab has reported.
  // A closed-out kit is kept for the record (reason, replacement link).
  const canDelete = can(staff, "kits.manage") && kit.labResults.length === 0 && kit.status !== "closed";
  const canChangePet = can(staff, "kits.manage") && Boolean(kit.petId) && kit.status !== "cancelled";
  // Results belong to the tube with this ID, so it's fixed once the lab has reported (see replaceKitCode).
  const canReplaceId = canCloseOut && Boolean(kit.petId) && kit.labResults.length === 0;
  const [messages, pets] = await Promise.all([listKitMessages(staff, kit.id), canChangePet ? petChoicesFor(kit) : []]);
  const otherPets = pets.filter((p) => p.id !== kit.petId);

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/kits" className="text-ink-muted hover:text-ink">← Tests</Link></p>
      <PageHeader icon={<FlaskConical className="size-6" />} title={<span className="font-mono">{kit.code}</span>} description={kitName(kit)} actions={<KitStatusBadge status={kit.status} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <DefinitionList
                items={[
                  { label: "Customer", value: kit.customer ? <Link className="text-brand-700 hover:underline" href={`/customers/${kit.customer.id}`}>{fullName(kit.customer)}</Link> : null },
                  { label: "Pet", value: kit.pet ? <Link className="text-brand-700 hover:underline" href={`/pets/${kit.pet.id}`}>{kit.pet.name}</Link> : <span className="text-amber-700">Not registered yet</span> },
                  { label: "Order", value: kit.order ? <Link className="text-brand-700 hover:underline" href={`/orders/${kit.order.id}`}>{orderRef(kit.order.number)}</Link> : null },
                  { label: "Shipped", value: formatDateTime(kit.shippedAt) },
                  { label: "Activated", value: formatDateTime(kit.activatedAt) },
                  { label: "Received at lab", value: formatDateTime(kit.receivedAt) },
                  { label: "Completed", value: formatDateTime(kit.completedAt) },
                  ...(kit.status === "closed"
                    ? [
                        { label: "Closed out", value: formatDateTime(kit.closedAt) },
                        { label: "Close-out reason", value: kit.closeReason ? KIT_CLOSE_REASON_META[kit.closeReason].label : null },
                        { label: "Replacement kit", value: kit.replacedBy ? kitLink(kit.replacedBy) : <span className="text-ink-muted">None linked</span> },
                      ]
                    : []),
                  ...(kit.replaces.length
                    ? [{ label: kit.replaces.length > 1 ? "Replaces kits" : "Replaces kit", value: <span className="flex flex-wrap gap-x-2">{kit.replaces.map((r) => <span key={r.id}>{kitLink(r)}{r.closeReason ? <span className="text-ink-muted"> ({KIT_CLOSE_REASON_META[r.closeReason].label})</span> : null}</span>)}</span> }]
                    : []),
                  { label: "Last update", value: formatDateTime(kit.statusChangedAt) },
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title="Lab results"
              description={
                released
                  ? "The customer's report is shown below, exactly as they see it. Results not yet released show here in full."
                  : "Each target the lab tested for, newest result first."
              }
              actions={released ? <Link href={`/kits/${kit.code}/results`} className={buttonClasses("secondary", "sm")}>Open full screen</Link> : null}
            />
            <CardBody className="space-y-6 text-sm">
              {kit.labResults.length === 0 ? <p className="text-ink-muted">No results yet.</p> : null}
              {kit.labResults.map((r) => {
                // Released results are in the customer's report below; list them in one line here.
                if (released && r.status === "released") {
                  return (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-ink-subtle">
                        Released {formatDateTime(r.releasedAt)}
                        {r.batchId ? (
                          <>
                            {" · "}
                            <Link href={`/lab-results/${r.batchId}`} className="text-brand-700 hover:underline">Lab run</Link>
                          </>
                        ) : r.legacyId ? " · from the old app" : ""}
                      </p>
                      {r.healthStatus ? <Badge tone={HEALTH[r.healthStatus][0]}>{HEALTH[r.healthStatus][1]}</Badge> : null}
                    </div>
                  );
                }
                const targets = [...r.targets].sort((a, b) => Number(b.call === "detected") - Number(a.call === "detected"));
                const detected = targets.filter((t) => t.call === "detected").length;
                return (
                  <div key={r.id} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {!targets.length ? "No targets recorded" : detected ? `${detected} of ${targets.length} detected` : `None of ${targets.length} detected`}
                        </p>
                        <p className="text-xs text-ink-subtle">
                          Reported {formatDateTime(r.reportedAt)}
                          {r.releasedAt ? ` · released ${formatDateTime(r.releasedAt)}` : ""}
                          {r.batchId ? (
                            <>
                              {" · "}
                              <Link href={`/lab-results/${r.batchId}`} className="text-brand-700 hover:underline">Lab run</Link>
                            </>
                          ) : r.legacyId ? " · from the old app" : ""}
                        </p>
                      </div>
                      <span className="flex gap-1">
                        {r.status !== "released" ? <Badge tone={RESULT_STATUS[r.status][0]}>{RESULT_STATUS[r.status][1]}</Badge> : null}
                        {r.healthStatus ? <Badge tone={HEALTH[r.healthStatus][0]}>{HEALTH[r.healthStatus][1]}</Badge> : null}
                      </span>
                    </div>
                    {canRelease && r.status === "pending" && r.batchId ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-3">
                        <p>The customer can&apos;t see this result yet.</p>
                        <Link href={`/lab-results/${r.batchId}?kit=${kit.code}` as Route} className={buttonClasses("brand", "sm")}>
                          Review and release
                        </Link>
                      </div>
                    ) : null}
                    {targets.length ? (
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                            <th className="py-1.5 pr-3 font-semibold">Target</th>
                            <th className="py-1.5 pr-3 text-right font-semibold">Cq</th>
                            <th className="py-1.5 text-right font-semibold">Result</th>
                          </tr>
                        </thead>
                        <tbody>
                          {targets.map((t) => {
                            const info = pathogenInfoFor(t.labCode, kit.species, kit.panel);
                            return (
                              <tr key={t.labCode} className="border-b border-line/60 last:border-0">
                                <td className="py-1.5 pr-3">
                                  {info?.name ?? readableTargetName(t.name)}
                                  {info?.commonName && info.commonName !== info.name ? <span className="text-xs text-ink-muted"> · {info.commonName}</span> : null}
                                </td>
                                <td className="py-1.5 pr-3 text-right tabular-nums text-ink-muted">{fmtCq(t.cq)}</td>
                                <td className="py-1.5 text-right">
                                  {t.call === "detected" ? <Badge tone="warning">Detected</Badge> : <span className="text-xs text-ink-muted">Not detected</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : null}
                  </div>
                );
              })}
            </CardBody>
          </Card>
        </div>
        <div className="space-y-6">
          {next.length ? (
            <Card>
              <CardHeader title="Change status" description="Only valid next steps are offered." />
              <CardBody className="space-y-3">
                {needsRelease ? (
                  <p className="text-sm text-ink-muted">
                    {runToRelease ? (
                      <>
                        To complete this kit, release its results from the{" "}
                        <Link href={`/lab-results/${runToRelease}?kit=${kit.code}` as Route} className="text-brand-700 hover:underline">lab run</Link>. The customer can&apos;t see them until then.
                      </>
                    ) : (
                      "This kit moves to Completed when its lab results are released."
                    )}
                  </p>
                ) : null}
                <StatusForm kitCode={kit.code!} next={next} />
              </CardBody>
            </Card>
          ) : null}
          {canChangePet ? (
            <Card>
              <CardHeader title="Change pet" description={`Registered to ${kit.pet?.name ?? "a pet"}. Use this when the kit was registered to the wrong pet.`} />
              <CardBody>
                {otherPets.length ? (
                  <ChangePetForm kitCode={kit.code!} choices={otherPets} hasResults={kit.labResults.length > 0} />
                ) : (
                  <p className="text-sm text-ink-muted">This customer has no other {kit.species}. Add the pet first.</p>
                )}
              </CardBody>
            </Card>
          ) : null}
          {canReplaceId ? (
            <Card>
              <CardHeader title="Replace kit ID" description="For a kit registered with the wrong ID. If we sent the customer a new kit, use Close out kit instead." />
              <CardBody><ReplaceKitIdForm kitCode={kit.code!} atLab={Boolean(kit.receivedAt)} /></CardBody>
            </Card>
          ) : null}
          {canCloseOut ? (
            <Card>
              <CardHeader title="Close out kit" description="For a kit that can't be completed: damaged or lost in transit, or no valid result. It won't show as completed and leaves the open pipeline." />
              <CardBody><CloseOutForm kitCode={kit.code!} /></CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title="Shipping" />
            <CardBody className="space-y-3 text-sm">
              {kit.shipments.length === 0 ? <p className="text-ink-muted">No labels yet.</p> : null}
              {kit.shipments.map((s) => (
                <div key={s.id} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{s.direction === "return" ? `Return mailer ${s.rmaNumber ?? ""}` : "Outbound"}</p>
                    <p className="font-mono text-xs text-ink-muted">
                      {s.trackingNumber ? (
                        <>
                          {CARRIER_LABEL[s.carrier] ?? s.carrier.toUpperCase()}{" "}
                          {s.trackingUrl ? (
                            <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                              {s.trackingNumber}
                            </a>
                          ) : (
                            s.trackingNumber
                          )}
                        </>
                      ) : (
                        "No tracking yet"
                      )}
                    </p>
                    {s.labelFormat && !["pending", "failed"].includes(s.status) ? (
                      <a href={`/api/v1/shipments/${s.id}/label`} target="_blank" rel="noreferrer" className="text-xs font-medium text-brand-700 hover:underline">
                        {s.labelFormat === "qr_png" ? "View QR code" : "View label"}
                      </a>
                    ) : null}
                  </div>
                  <ShipmentStatusBadge status={s.status} />
                </div>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Messages" description="Emails and texts the customer got about this kit." />
            <CardBody>
              <MessageList items={messages} empty="No messages about this kit yet." />
            </CardBody>
          </Card>
          {canDelete ? (
            <Card>
              <CardHeader title="Delete kit" />
              <CardBody>
                <DeleteKitButton
                  code={kit.code!}
                  orderLabel={kit.order ? orderRef(kit.order.number) : null}
                  mailers={kit.shipments.filter((s) => s.direction === "return" && s.rmaNumber).map((s) => s.rmaNumber!)}
                  goTo={(kit.order ? `/orders/${kit.order.id}` : kit.customer ? `/customers/${kit.customer.id}` : "/kits") as Route}
                />
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
      {released ? (
        <section className="mt-6">
          <h2 className="mb-3 text-base font-semibold text-ink">What the customer sees</h2>
          <div className="overflow-hidden rounded-card border border-line">
            <CustomerReportFrame src={`/kits/${kit.code}/results?embed=1`} title={`Lab report for ${kit.code}, as the customer sees it`} />
          </div>
        </section>
      ) : null}
      <Card className="mt-6">
        <CardHeader title="Timeline" description="Every status change, who made it, and when." />
        <CardBody><Timeline events={kit.timeline} /></CardBody>
      </Card>
    </>
  );
}
