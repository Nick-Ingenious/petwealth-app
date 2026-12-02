import { closeOutKit } from "@petwealth/api";
import { apiRoute } from "@/lib/api-route";

/** Close out a kit that can't be completed (damaged or lost in transit, or no valid result). */
export const POST = apiRoute<{ code: string }>(async ({ staff, req, params }) => {
  const body = (await req.json()) as {
    reason?: string;
    note?: string;
    replacementKitCode?: string;
  };
  return closeOutKit(staff, {
    kitCode: decodeURIComponent(params.code),
    reason: body.reason as never,
    note: body.note,
    replacementKitCode: body.replacementKitCode,
  });
});
