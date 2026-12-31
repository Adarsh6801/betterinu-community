import { siteName, siteTimeZone, siteUrl } from "@/lib/env";
import { formatDateTime } from "@/lib/time";

export type EmailKind =
  | "registered" | "reminder_day" | "reminder_hour" | "schedule_changed" | "schedule_cancelled"
  | "missed" | "attended" | "task_reviewed" | "certificate";

export type EmailData = { name: string; title: string; slug: string; scheduleId: string; startsAt: string; timeZone?: string | null };

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Puts any message into the Betterinu email layout. */
export function emailLayout(subject: string, name: string, lines: string[], action?: { label: string; url: string }) {
  const greeting = name ? `Hello ${name},` : "Hello,";
  return {
    subject,
    text: [greeting, "", ...lines, "", ...(action ? [`${action.label}: ${action.url}`, ""] : []), siteName].join("\n"),
    html: `<div style="background:#f4f7f4;padding:24px 12px"><div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#101613;background:#ffffff;max-width:560px;margin:0 auto;border-top:6px solid #008236;padding:28px">
<p style="margin:0 0 20px;font-size:22px;font-weight:900;color:#186332">Betterinu</p>
<p>${escape(greeting)}</p>${lines.map((line) => `<p>${escape(line)}</p>`).join("")}
${action ? `<p style="margin:26px 0"><a href="${escape(action.url)}" style="display:inline-block;background:#186332;color:#ffffff;padding:12px 20px;border-radius:3px;font-weight:bold;text-decoration:none">${escape(action.label)}</a></p>` : ""}
<p style="color:#56635b;font-size:14px;margin-bottom:0">${escape(siteName)}</p></div></div>`,
  };
}

export function emailContent(kind: EmailKind, data: EmailData) {
  const when = formatDateTime(data.startsAt, data.timeZone || siteTimeZone);
  const join = { label: "Open the join page", url: `${siteUrl}/join/${data.scheduleId}` };
  const session = { label: "See other dates", url: `${siteUrl}/sessions/${data.slug}` };
  const mine = { label: "Go to my sessions", url: `${siteUrl}/my-sessions` };

  const [subject, lines, action] = ({
    registered: [`You are registered: ${data.title}`,
      [`Your place is confirmed for ${when}.`, "The Join button opens on the website 10 minutes before the start."], join],
    reminder_day: [`Tomorrow: ${data.title}`, [`Your session starts on ${when}.`], join],
    reminder_hour: [`Starting soon: ${data.title}`, [`Your session starts at ${when}.`,
      "Please enter Zoom with the same name you registered with, so the host can let you in."], join],
    schedule_changed: [`New time: ${data.title}`, [`This session has moved. It now starts on ${when}.`,
      "If that does not suit you, you can cancel from My sessions."], mine],
    schedule_cancelled: [`Cancelled: ${data.title}`, [`The session planned for ${when} has been cancelled.`,
      "You can register for another date when one is available."], session],
    missed: [`We missed you: ${data.title}`, [`You were marked as not attending on ${when}.`,
      "You can register again when the session has another date."], session],
    attended: [`Thanks for attending: ${data.title}`, ["Complete the remaining steps to receive your certificate."], mine],
    task_reviewed: [`Your task was reviewed: ${data.title}`, ["Open the session to see the result and any comments."], mine],
    certificate: [`Your certificate is ready: ${data.title}`, ["You have completed everything. Your certificate is ready to download."],
      { label: "View my certificates", url: `${siteUrl}/certificates` }],
  } satisfies Record<EmailKind, [string, string[], { label: string; url: string }]>)[kind];
  return emailLayout(subject, data.name, lines, action);
}
