import { clockTime, medicineReminderCopy, type MedicineDue } from "@petwealth/domain";
import { FONT, button, escapeHtml, layout, paragraph } from "./layout";

/** A dose is due now, for one or more medicines and pets. Only for doses a week or more apart. */
export function medicineReminderEmail(d: { firstName: string | null; due: MedicineDue[]; logUrl: string; settingsUrl: string }): { subject: string; html: string; text: string } {
  const several = d.due.length > 1;
  const subject = medicineReminderCopy(d.due).title;
  const hi = d.firstName ? `Hi ${d.firstName},` : "Hi,";
  const intro = several ? "These are due today, going by the schedules you set." : "This is due today, going by the schedule you set.";
  const after = "Once it's given, mark it in the log so you have a record. For questions about a medicine or a dose, ask your vet.";
  const lines = d.due.map((x) => ({ what: `${x.petName}: ${x.name}`, detail: `${x.dose ? `${x.dose}, due` : "Due"} at ${clockTime(x.time)}` }));

  const html = layout({
    preheader: lines.map((l) => `${l.what}. ${l.detail}`).join(". "),
    eyebrow: "Medicine reminder",
    headline: subject,
    body: `
      ${paragraph(escapeHtml(hi))}
      ${paragraph(escapeHtml(intro))}
      ${lines
        .map(
          (l) =>
            `<tr><td style="padding:12px 0;border-top:1px solid #e4e4e7;font-family:${FONT};font-size:16px;line-height:1.5;color:#1b2330"><strong>${escapeHtml(l.what)}</strong><br><span style="color:#3f3f46">${escapeHtml(l.detail)}</span></td></tr>`,
        )
        .join("")}
      ${button("Open the log", d.logUrl)}
      ${paragraph(escapeHtml(after), "20px 0 8px", "14px", "#71717a")}
      ${paragraph(`Don't want these? <a href="${escapeHtml(d.settingsUrl)}" style="color:#5b3fd6">Turn off medicine reminders</a>`, "0", "14px", "#71717a")}`,
  });

  const text = [hi, "", intro, "", ...lines.map((l) => `${l.what}. ${l.detail}`), "", `Open the log: ${d.logUrl}`, "", after, `Turn off medicine reminders: ${d.settingsUrl}`].join("\n");
  return { subject, html, text };
}
