import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { listWholesaleAccounts } from "@petwealth/api";
import { Card } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { TIME_ZONE } from "@/lib/format";
import { WholesaleOrderForm } from "./order-form";

export const metadata = { title: "Record wholesale order" };

export default async function NewWholesaleOrderPage() {
  const staff = await requireStaff("wholesale.manage");
  const accounts = await listWholesaleAccounts(staff);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={"/wholesale" as never} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800">
        <ChevronLeft className="size-4" aria-hidden /> Wholesale
      </Link>
      <div>
        <h1 className="font-display text-[30px] leading-tight font-normal tracking-[-0.03em] text-ink">Record a wholesale order</h1>
        <p className="mt-1 text-sm text-ink-muted">
          The total counts in revenue for the order date&apos;s month, and the kits in &ldquo;Kits ordered by type&rdquo;. Nothing is sent to anyone and no kits are created.
        </p>
      </div>
      <Card className="p-6">
        <WholesaleOrderForm accounts={accounts} today={today} />
      </Card>
    </div>
  );
}
