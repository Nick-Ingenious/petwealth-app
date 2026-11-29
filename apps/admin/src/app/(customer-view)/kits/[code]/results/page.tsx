import Link from "next/link";
import { notFound } from "next/navigation";
import { AppError, getKit, getKitLabReport } from "@petwealth/api";
import { parseKitCode } from "@petwealth/domain";
import { ReportView } from "@petwealth/lab-report/view";
import { requireStaff } from "@/lib/auth";
import { fullName } from "@/lib/format";

export const metadata = { title: "Customer view" };

/** The portal's own sans stack (from @petwealth/ui), in place of the admin's Plus Jakarta Sans. */
const PORTAL_FONT = '"Sofia Pro", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

/** The kit's lab report exactly as the customer sees it in the portal (same component and data). */
/** ?embed=1: shown inside the kit page, so without the support bar. */
export default async function CustomerReport({ params, searchParams }: PageProps<"/kits/[code]/results">) {
  const staff = await requireStaff("kits.view");
  const code = parseKitCode(decodeURIComponent((await params).code))?.code;
  if (!code) notFound();
  const [report, kit] = await Promise.all([
    getKitLabReport(staff, code),
    getKit(staff, code).catch((e) => {
      if (e instanceof AppError && e.status === 404) notFound();
      throw e;
    }),
  ]);
  if (!report) notFound();
  const customer = kit.customer;
  const embedded = (await searchParams).embed === "1";
  return (
    <div style={{ fontFamily: PORTAL_FONT }}>
      {embedded ? null : (
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-brand-600 px-4 py-2 text-sm text-white print:hidden">
        <p>
          <span className="font-semibold">Customer view.</span> This is what {customer ? fullName(customer) : "the customer"} sees in the app.
        </p>
        <span className="flex gap-4">
          {customer ? (
            <Link href={`/customers/${customer.id}`} className="underline underline-offset-2">Customer</Link>
          ) : null}
          <Link href={`/kits/${code}`} className="underline underline-offset-2">Back to kit</Link>
        </span>
      </div>
      )}
      <ReportView report={report} links={{ register: customer ? `/customers/${customer.id}` : `/kits/${code}` }} />
    </div>
  );
}
