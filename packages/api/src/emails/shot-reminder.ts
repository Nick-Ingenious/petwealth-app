import { shotDay, shotReminderCopy, type ShotDue } from "@petwealth/domain";
import { FONT, button, escapeHtml, layout, paragraph } from "./layout";

/** A month before the next shot is due: what's due and when, for one or more shots and pets. */
export function shotReminderEmail(d: { firstName: string | null; shots: ShotDue[]; logUrl: string; settingsUrl: string }): { subject: string; html: string; text: string } {
  const several = d.shots.length > 1;
  const subject = shotReminderCopy(d.shots).title;
  const hi = d.firstName ? `Hi ${d.firstName},` : "Hi,";
  const intro = several
    ? "These shots are coming up, going by the dates you logged. It's a good time to book with your vet."
    : "This shot is coming up, going by the date you logged. It's a good time to book with your vet.";
  const after = "Once it's done, log the new shot with its next date and we'll remind you again. Your vet can confirm what your pet needs and when.";
  const lines = d.shots.map((x) => ({ what: `${x.petName}: ${x.label}`, when: `Due ${shotDay(x.dueOn)}` }));

  const html = layout({
    preheader: lines.map((l) => `${l.what}, ${l.when.toLowerCase().replace(/^due (.)/, (_, c: string) => `due ${c.toUpperCase()}`)}`).join(". "),
    eyebrow: "Shot reminder",
    headline: subject,
    body: `
      ${paragraph(escapeHtml(hi))}
      ${paragraph(escapeHtml(intro))}
      ${lines
        .map(
          (l) =>
            `<tr><td style="padding:12px 0;border-top:1px solid #e4e4e7;font-family:${FONT};font-size:16px;line-height:1.5;color:#1b2330"><strong>${escapeHtml(l.what)}</strong><br><span style="color:#3f3f46">${escapeHtml(l.when)}</span></td></tr>`,
        )
        .join("")}
      ${button("Open the log", d.logUrl)}
      ${paragraph(escapeHtml(after), "20px 0 8px", "14px", "#71717a")}
      ${paragraph(`Don't want these? <a href="${escapeHtml(d.settingsUrl)}" style="color:#5b3fd6">Turn off shot reminders</a>`, "0", "14px", "#71717a")}`,
  });

  const text = [hi, "", intro, "", ...lines.map((l) => `${l.what}. ${l.when}`), "", `Open the log: ${d.logUrl}`, "", after, `Turn off shot reminders: ${d.settingsUrl}`].join("\n");
  return { subject, html, text };
}
