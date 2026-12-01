import Link from "next/link";
import { notFound } from "next/navigation";
import { Send } from "lucide-react";
import { AppError, getMessage } from "@petwealth/api";
import { Card, CardBody, CardHeader, PageHeader } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { MESSAGE_STATUS, MessageStatusBadge, messageTypeLabel } from "@/lib/messages";

export const metadata = { title: "Message" };

/** Inline images (the FedEx QR) travel as attachments; show a placeholder where they sat. */
const CID_PLACEHOLDER =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><rect width="220" height="220" rx="12" fill="#f4f4f5"/><text x="110" y="115" font-family="sans-serif" font-size="13" fill="#71717a" text-anchor="middle">FedEx code (attached)</text></svg>`,
  );

export default async function MessagePage({ params }: PageProps<"/messages/[id]">) {
  const staff = await requireStaff("customers.view");
  const { id } = await params;
  const m = await getMessage(staff, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const html = m.channel === "email" && m.body ? m.body.replace(/src=(["'])cid:[^"']*\1/g, `src="${CID_PLACEHOLDER}"`) : null;
  const rows: [string, React.ReactNode][] = [
    ["To", m.channel === "sms" ? (m.customerPhone ?? "No phone") : m.customerEmail],
    ["Customer", <Link key="c" href={`/customers/${m.customerId}`} className="text-brand-700 hover:underline">{m.customerName ?? m.customerEmail}</Link>],
    [
      "Kits",
      m.kitCodes.length ? (
        <span key="k" className="flex flex-wrap gap-1">
          {m.kitCodes.map((c) => (
            <Link key={c} href={`/kits/${c}`} className="rounded-full bg-canvas px-2 py-0.5 font-mono text-xs hover:bg-brand-50">{c}</Link>
          ))}
        </span>
      ) : "None",
    ],
    ["Status", <span key="s" className="flex flex-col gap-1"><MessageStatusBadge status={m.status} /><span className="text-xs text-ink-muted">{MESSAGE_STATUS[m.status]?.help}</span></span>],
    ["Queued", formatDateTime(m.createdAt)],
    ["Sent", m.sentAt ? formatDateTime(m.sentAt) : "Not yet"],
    ["Delivered", m.deliveredAt ? formatDateTime(m.deliveredAt) : m.status === "failed" ? "No" : "No receipt yet"],
  ];
  if (m.channel === "email") rows.push(["Opened", m.openedAt ? formatDateTime(m.openedAt) : "Not that we know of"]);
  if (m.error) rows.push([m.status === "skipped" ? "Why not sent" : "Problem", <span key="e" className="text-red-700">{m.error}</span>]);

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/messages" className="text-ink-muted hover:text-ink">← Messages</Link></p>
      <PageHeader icon={<Send className="size-6" />} title={messageTypeLabel(m.template)} description={m.subject ?? (m.channel === "sms" ? "Text message" : "Email")} />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card>
          <CardHeader title="Details" />
          <CardBody>
            <dl className="space-y-3 text-sm">
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">{label}</dt>
                  <dd className="mt-0.5">{value}</dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="What the customer received" />
          <CardBody>
            {html ? (
              // sandbox with no permissions: no scripts, no forms, links can't navigate the admin.
              <iframe title="Email as sent" srcDoc={html} sandbox="" className="h-[70vh] w-full rounded-lg border border-line bg-white" />
            ) : m.channel === "sms" && m.body ? (
              <p className="max-w-sm whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-canvas px-4 py-3 text-sm">{m.body}</p>
            ) : (
              <p className="text-sm text-ink-muted">
                {m.status === "queued" || m.status === "skipped"
                  ? "Nothing was sent yet, so there's no copy."
                  : "No copy saved. We started keeping copies on December 1, 2026; messages sent before then show their details only."}
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
