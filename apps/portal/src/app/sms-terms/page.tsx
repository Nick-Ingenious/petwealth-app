import { Header, Screen } from "@/components/brand";
import { SUPPORT_EMAIL } from "@/lib/support";

export const metadata = { title: "Kit text alerts terms" };

/**
 * Terms for the app's kit text alerts, linked from the opt-in checkbox. Public (no sign-in), so
 * Twilio's toll-free reviewers and carriers can read it. Covers only the app's kit updates;
 * marketing texts from petwealth.com are a separate sign-up with their own terms.
 * Keep it in step with SmsConsentText and the templates in packages/api/src/sms/kit-texts.ts.
 */
export default function SmsTermsPage() {
  const h2 = "mt-8 text-lg font-semibold text-ink";
  const p = "mt-2 text-zinc-600";
  const link = "font-semibold underline underline-offset-2";
  return (
    <Screen>
      <Header />
      <main className="py-6">
        <h1 className="text-3xl font-semibold text-ink">Kit text alerts</h1>
        <p className="mt-2 text-sm text-zinc-500">Last updated December 4, 2026</p>

        <h2 className={h2}>What we text</h2>
        <p className={p}>
          If you turn on text alerts in your Petwealth account, we text you about your own kit only: a reminder to mail your
          sample, and when it&apos;s on the way to our lab, arrives at the lab, and when your results are ready. These are kit
          updates, never marketing or promotional messages.
        </p>

        <h2 className={h2}>How you sign up</h2>
        <p className={p}>
          When you set up your account in the Petwealth app or at app-v2.petwealth.com, you can tick the optional text alerts box
          under your mobile number. The box starts unticked. Text alerts are not required to buy a kit or use your account, and
          you can turn them on or off any time under My Information.
        </p>

        <h2 className={h2}>How often, and what it costs</h2>
        <p className={p}>
          Message frequency varies: usually a few texts per kit. Message and data rates may apply. Texts come from (855) 893-0444.
        </p>

        <h2 className={h2}>Stop or get help</h2>
        <p className={p}>
          Reply STOP to any text to opt out; we&apos;ll confirm and send nothing more. Reply START to opt back in. Reply HELP for
          help, or email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={link}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>

        <h2 className={h2}>Your privacy</h2>
        <p className={p}>
          We don&apos;t sell your mobile number, and we don&apos;t share it or your text opt-in with third parties or affiliates
          for marketing or promotional purposes. We share it only with the providers that deliver our texts. More in our{" "}
          <a href="https://petwealth.com/pages/privacy-policy" target="_blank" rel="noreferrer" className={link}>
            Privacy Policy
          </a>
          .
        </p>

        <h2 className={h2}>Good to know</h2>
        <p className={p}>
          Carriers are not liable for delayed or undelivered messages. These terms cover only kit text alerts from your Petwealth
          account. Any marketing texts you sign up for on petwealth.com are a separate sign-up with their own terms.
        </p>
      </main>
    </Screen>
  );
}
