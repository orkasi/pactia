import { db, now } from "./db";
import { config } from "./config";
import { checkLink, linksDue } from "./links";
import { dealTimeline, type DealRow } from "./deals";
import { sendMail } from "./mail";
import { logEvent } from "./events";

async function sendReminders() {
  const deals = db.prepare(
    `SELECT d.*, b.name brand_name, u.email owner_email, EXISTS(SELECT 1 FROM renewals r WHERE r.deal_id = d.id AND r.status = 'open') offer_open FROM deals d JOIN brands b ON b.id = d.brand_id JOIN users u ON u.id = d.user_id
     WHERE d.status = 'signed' AND d.sample = 0 AND d.reminded_at IS NULL AND u.email IS NOT NULL`
  ).all() as (DealRow & { owner_email: string; offer_open: number })[];
  let sent = 0;
  for (const d of deals) {
    const t = dealTimeline(d);
    if (t.phase !== "ending") continue;
    if (!db.prepare(`UPDATE deals SET reminded_at = ? WHERE id = ? AND reminded_at IS NULL`).run(now(), d.id).changes) continue;
    await sendMail({
      to: d.owner_email,
      subject: `${d.brand_name}: usage ends in ${t.days_left} day${t.days_left === 1 ? "" : "s"}`,
      text: `Your deal "${d.title}" with ${d.brand_name} ends on ${t.end_date}.\n\n${d.offer_open ? "They have a renewal offer waiting. You can see it here:" : "Send them a renewal link so they can pay to keep using your video:"}\n${config.appUrl}/app/deals/${d.id}`,
    }).catch((e) => console.error("[mail]", e));
    logEvent("reminder.sent", { dealId: d.id, data: { days_left: t.days_left } });
    sent++;
  }
  return sent;
}

async function checkDueLinks() {
  const due = linksDue();
  for (const l of due) {
    await checkLink(l);
    await new Promise((r) => setTimeout(r, 400));
  }
  return due.length;
}

const g = globalThis as unknown as { __pactiaJobs?: boolean };
export async function runJobs() {
  if (g.__pactiaJobs) return { skipped: true };
  g.__pactiaJobs = true;
  try {
    const links = await checkDueLinks();
    const reminders = await sendReminders();
    return { links, reminders };
  } finally {
    g.__pactiaJobs = false;
  }
}
