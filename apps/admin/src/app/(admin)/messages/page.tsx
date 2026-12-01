import Link from "next/link";
import { Mail, MessageSquare, Send } from "lucide-react";
import { MESSAGE_STATUSES, listMessages } from "@petwealth/api";
import { Card, EmptyState, PageHeader, TBody, TD, TH, THead, TR, Table } from "@petwealth/ui";
import { FilterSelect, SearchBox } from "@/components/list-controls";
import { Pagination } from "@/components/pagination";
import { requireStaff } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/format";
import { MESSAGE_STATUS, MESSAGE_TYPE_LABEL, MessageStatusBadge, messageTypeLabel } from "@/lib/messages";

export const metadata = { title: "Messages" };

const SHOW_KITS = 3;

export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const staff = await requireStaff("customers.view");
  const sp = await searchParams;
  const page = await listMessages(staff, sp);

  return (
    <>
      <PageHeader
        icon={<Send className="size-6" />}
        title="Messages"
        description="Every email and text the app sends to customers: what it was, when it went out and whether it arrived."
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchBox placeholder="Search by customer, email, phone, kit ID or subject…" />
        <FilterSelect name="template" label="All messages" options={Object.entries(MESSAGE_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect name="status" label="All statuses" options={MESSAGE_STATUSES.map((value) => ({ value, label: MESSAGE_STATUS[value].label }))} />
        <FilterSelect name="channel" label="Email and text" options={[{ value: "email", label: "Email" }, { value: "sms", label: "Text" }]} />
      </div>
      <Card className="overflow-hidden">
        {page.items.length === 0 ? (
          <EmptyState icon={<Send className="size-8" />} title="No messages match" description="Try a different search or clear the filters." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <tr>
                  <TH>Message</TH>
                  <TH>Customer</TH>
                  <TH>Kits</TH>
                  <TH>Status</TH>
                  <TH>Sent</TH>
                  <TH>
                    <span className="sr-only">View</span>
                  </TH>
                </tr>
              </THead>
              <TBody>
                {page.items.map((m) => {
                  const extra = m.kitCodes.length - SHOW_KITS;
                  const when = m.sentAt ?? m.createdAt;
                  return (
                    <TR key={m.key} className="align-top">
                      <TD>
                        <p className="flex items-center gap-1.5 font-medium">
                          {m.channel === "sms" ? <MessageSquare className="size-4 text-ink-muted" aria-label="Text" /> : <Mail className="size-4 text-ink-muted" aria-label="Email" />}
                          {messageTypeLabel(m.template)}
                        </p>
                        {m.subject ? <p className="max-w-72 truncate text-xs text-ink-muted" title={m.subject}>{m.subject}</p> : null}
                      </TD>
                      <TD>
                        <Link href={`/customers/${m.customerId}`} className="text-brand-700 hover:underline">
                          {m.customerName ?? m.customerEmail}
                        </Link>
                        <p className="text-xs text-ink-muted">{m.channel === "sms" ? m.customerPhone : m.customerEmail}</p>
                      </TD>
                      <TD>
                        <div className="flex min-w-32 max-w-60 flex-wrap gap-1">
                          {m.kitCodes.slice(0, SHOW_KITS).map((c) => (
                            <Link key={c} href={`/kits/${c}`} className="whitespace-nowrap rounded-full bg-canvas px-2 py-0.5 font-mono text-xs text-ink hover:bg-brand-50">
                              {c}
                            </Link>
                          ))}
                          {extra > 0 ? <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700" title={m.kitCodes.slice(SHOW_KITS).join(", ")}>+{extra} more</span> : null}
                        </div>
                      </TD>
                      <TD>
                        <MessageStatusBadge status={m.status} />
                        {m.openedAt ? <p className="mt-1 text-xs text-ink-muted">Opened {formatDate(m.openedAt)}</p> : null}
                        {m.error && (m.status === "failed" || m.status === "skipped" || m.status === "queued") ? (
                          <p className="mt-1 max-w-56 text-xs text-ink-muted line-clamp-2" title={m.error}>{m.error}</p>
                        ) : null}
                      </TD>
                      <TD className="whitespace-nowrap text-ink-muted">
                        <p>{formatDate(when)}</p>
                        <p className="text-xs">{formatTime(when)}</p>
                      </TD>
                      <TD className="text-right">
                        <Link href={`/messages/${m.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                          View
                        </Link>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </div>
        )}
      </Card>
      <Pagination {...page} noun="messages" basePath="/messages" searchParams={sp} />
    </>
  );
}
