import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AppError, getWholesaleOrder, listWholesaleAccounts } from "@petwealth/api";
import { Card } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { TIME_ZONE, orderRef } from "@/lib/format";
import { WholesaleOrderForm } from "../../new/order-form";

export const metadata = { title: "Edit wholesale order" };

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export default async function EditWholesaleOrderPage({
  params,
}: PageProps<"/wholesale/[id]/edit">) {
  const staff = await requireStaff("wholesale.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [order, accounts] = await Promise.all([
    getWholesaleOrder(staff, id).catch((e) => {
      if (e instanceof AppError && e.status === 404) notFound();
      throw e;
    }),
    listWholesaleAccounts(staff),
  ]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
  const ref = orderRef(order.number);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href={`/wholesale/${id}` as never}
        className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800"
      >
        <ChevronLeft className="size-4" aria-hidden /> {ref}
      </Link>
      <div>
        <h1 className="font-display text-[30px] leading-tight font-normal tracking-[-0.03em] text-ink">
          Edit {ref}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Revenue and &ldquo;Kits ordered by type&rdquo; follow your changes, including to another
          month if you change the date. The activity log keeps what it was before.
        </p>
      </div>
      <Card className="p-6">
        <WholesaleOrderForm
          accounts={accounts}
          today={today}
          order={{
            id: order.id,
            accountId: order.account.id,
            orderDate: order.orderDate,
            totalCents: order.totalCents,
            kits: order.kits,
            note: order.note,
          }}
        />
      </Card>
    </div>
  );
}
