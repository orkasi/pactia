import { z } from "zod";
import { db } from "./db";
import { sha256 } from "./ids";
import { config } from "./config";
import { brandMessage } from "./brandmail";
import { money } from "./format";
import { logEvent } from "./events";
import { sendMail } from "./mail";
import { BadRequest, getDeal, getDealRow, sendDeal } from "./deals";
import type { User } from "./session";

const EmailInput = z.object({ kind: z.enum(["sign", "renewal", "fee"]), url: z.string().max(300).nullish() });
const DAILY = 20;

const recent = (where: string, ...args: unknown[]) =>
  (db.prepare(`SELECT COUNT(*) n FROM events WHERE type = 'brand.emailed' AND ${where}`).get(...args) as { n: number }).n;

export async function emailBrand(user: User, dealId: string, raw: unknown) {
  const { kind, url } = EmailInput.parse(raw);
  if (!user.email) throw new BadRequest("Sign in to send emails from Pactia.");
  const row = getDealRow(user, dealId);
  const d = getDeal(user, dealId);
  const to = d.brand.contact_email;
  if (!to) throw new BadRequest(`Add ${d.brand.name}'s email first.`);
  if (d.sample && kind !== "sign") throw new BadRequest("This is a sample deal, so there's nobody to email.");
  if (recent(`deal_id = ? AND data = ? AND created_at > datetime('now', '-10 minutes')`, d.id, JSON.stringify({ kind })))
    throw new BadRequest(`You emailed ${d.brand.name} about this a few minutes ago.`);
  if (recent(`user_id = ? AND created_at > datetime('now', '-1 day')`, user.id) >= DAILY)
    throw new BadRequest(`You can send up to ${DAILY} emails a day from Pactia.`);

  let link: string | null = null, extra = {};
  if (kind === "sign") {
    if (d.status !== "draft" && d.status !== "sent") throw new BadRequest("These terms can't be sent right now.");
    const t = url?.startsWith(`${config.appUrl}/s/`) ? url.slice(config.appUrl.length + 3) : null;
    link = t && row.status === "sent" && row.sign_token_hash === sha256(t) ? url! : sendDeal(user, d.id).sign_url;
  } else if (kind === "renewal") {
    const r = d.renewals.find((x) => x.status === "open" && x.renewal_url);
    if (!r) throw new BadRequest("There's no open renewal offer to send.");
    link = r.renewal_url;
    extra = { days: r.extra_days, price: money(r.price_cents, r.currency) };
  } else {
    if (d.status !== "signed" || !d.fee_cents || d.fee_paid_at) throw new BadRequest("There's no fee to ask for.");
    link = d.pay_url;
  }

  const who = user.name?.trim() || user.email;
  const { subject, body } = brandMessage(kind, d, link, extra);
  const text = `${body}\n\nThanks,\n${who}\n\n--\nSent with Pactia for ${who}. Reply to this email to reach them.`;
  await sendMail({ to, subject, text, fromName: `${who} via Pactia`, replyTo: user.email });
  logEvent("brand.emailed", { dealId: d.id, userId: user.id, data: { kind } });
  return { sent_to: to, ...(kind === "sign" && { sign_url: link }) };
}
