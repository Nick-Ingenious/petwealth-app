import Link from "next/link";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { myRenewingMemberships, storeOptionsFromEnv } from "@petwealth/api";
import { deleteAccountMembershipNotice } from "@petwealth/domain";
import { Screen } from "@/components/brand";
import { requireCustomer } from "@/lib/auth";
import { DeleteAccountForm } from "./delete-form";

export const metadata = { title: "Delete account" };

export default async function DeleteAccountPage() {
  const ctx = await requireCustomer({ next: "/delete-account", allowOnboarding: true });
  const { petNames, accountUrl } = await myRenewingMemberships(ctx, storeOptionsFromEnv());
  const notice = deleteAccountMembershipNotice(petNames);
  return (
    <Screen>
      <header className="-mx-5 mb-6 flex items-center gap-4 border-b border-zinc-200 px-5 py-5">
        <Link href="/" aria-label="Back" className="p-1">
          <ChevronLeft className="size-7" />
        </Link>
        <h1 className="text-3xl font-semibold">Delete account</h1>
      </header>
      <h2 className="text-2xl font-semibold">Delete your account</h2>
      <section className="mt-5 rounded-2xl bg-white p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-[#5F666B]">What we delete</p>
        <p className="mt-1 text-base text-zinc-700">Your account, your pets and their photos, and your reports.</p>
        <p className="mt-4 text-xs font-bold uppercase tracking-wide text-[#5F666B]">What we keep</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-base text-zinc-700">
          <li>Your kits&apos; test scores and kit records, without your name or any information about your pet.</li>
          <li>Order and payment records are kept and handled by our team.</li>
        </ul>
      </section>
      {notice ? (
        <section className="mt-4 rounded-2xl border border-[#E8D9B5] bg-[#FBF6EA] p-5">
          <p className="text-base font-semibold text-ink">{notice.title}</p>
          <p className="mt-1 text-base text-zinc-700">{notice.body}</p>
          <a
            href={accountUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-2 text-base font-semibold text-[#0E4655] underline underline-offset-2"
          >
            Cancel on petwealth.com
            <ExternalLink className="size-4" aria-hidden />
          </a>
        </section>
      ) : null}
      <p className="my-5 text-base text-zinc-700">This can&apos;t be undone. We&apos;ll confirm here when it&apos;s done.</p>
      <DeleteAccountForm />
    </Screen>
  );
}
