/**
 * The text alerts opt-in wording. It is the opt-in shown to Twilio for
 * toll-free verification, so it covers one use case (kit updates, never
 * marketing) and names the brand, frequency, rates, STOP/HELP, Terms and
 * Privacy. Keep it in step with SMS_CONSENT in apps/mobile and docs/SMS.md.
 */
export function SmsConsentText() {
  const link = "underline underline-offset-2 hover:text-zinc-900";
  return (
    <>
      Text me updates about my Petwealth kit: a reminder to mail my sample, and when it&apos;s on the way to the lab,
      arrives, and when results are ready. Kit updates only, no marketing. Optional. Message frequency varies. Message
      &amp; data rates may apply. Reply STOP to opt out, HELP for help.{" "}
      <a href="https://petwealth.com/pages/terms" target="_blank" rel="noreferrer" className={link}>
        Terms
      </a>{" "}
      &amp;{" "}
      <a href="https://petwealth.com/pages/privacy-policy" target="_blank" rel="noreferrer" className={link}>
        Privacy Policy
      </a>
      .
    </>
  );
}
