import Link from "next/link";
import type { Route } from "next";
import { Mail, MessageSquare } from "lucide-react";
import type { MessageStatus } from "@petwealth/api";
import { formatDateTime } from "@/lib/format";
import { MessageStatusBadge, messageTypeLabel } from "@/lib/messages";

export interface MessageListItem {
  id: string;
  channel: string;
  template: string;
  status: MessageStatus;
  createdAt: Date;
  sentAt: Date | null;
  openedAt?: Date | null;
  error?: string | null;
}

/** Compact list of messages for a kit or customer card; each row opens the full message. */
export function MessageList({ items, empty = "No messages sent." }: { items: MessageListItem[]; empty?: string }) {
  if (!items.length) return <p className="text-sm text-ink-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {items.map((m) => (
        <li key={m.id}>
          <Link href={`/messages/${m.id}` as Route} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-canvas">
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                {m.channel === "sms" ? <MessageSquare className="size-3.5 shrink-0 text-ink-muted" aria-label="Text" /> : <Mail className="size-3.5 shrink-0 text-ink-muted" aria-label="Email" />}
                <span className="truncate">{messageTypeLabel(m.template)}</span>
              </span>
              <span className="block text-xs text-ink-subtle">
                {m.channel === "sms" ? "Text" : "Email"} · {formatDateTime(m.sentAt ?? m.createdAt)}
                {m.openedAt ? " · opened" : ""}
              </span>
              {m.error && m.status !== "sent" && m.status !== "delivered" ? <span className="block truncate text-xs text-ink-muted" title={m.error}>{m.error}</span> : null}
            </span>
            <MessageStatusBadge status={m.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
