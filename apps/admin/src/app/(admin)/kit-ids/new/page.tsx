import Link from "next/link";
import { QrCode } from "lucide-react";
import { nextKitCodes } from "@petwealth/api";
import { Card, CardBody, CardHeader, PageHeader } from "@petwealth/ui";
import { requireStaff } from "@/lib/auth";
import { GenerateForm } from "./generate-form";

export const metadata = { title: "Generate kit IDs" };

export default async function NewKitBatchPage() {
  const staff = await requireStaff("kits.generate");
  const next = await nextKitCodes(staff);
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/kit-ids" className="text-ink-muted hover:text-ink">← Kit IDs</Link></p>
      <PageHeader icon={<QrCode className="size-6" />} title="Generate kit IDs" description="One batch is one species and test. Run it again for each kit type you're ordering." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="New batch" />
          <CardBody>
            <GenerateForm next={next} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="How it works" />
          <CardBody className="space-y-3 text-sm text-ink-muted">
            <p>Each kit type has its own numbering. New IDs start at 500-000, so they never repeat an ID the old app printed.</p>
            <p>Each QR code opens the customer app with the kit ID filled in, at the same address as the kits already in circulation.</p>
            <p>After generating, download the CSV, label sheet or QR images and send them to the manufacturer.</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
