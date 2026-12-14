import { z } from "zod";
import { db, now } from "./db";
import { id, sha256, token } from "./ids";
import { config, stripeMode } from "./config";
import { logEvent } from "./events";
import { BadRequest, NotFound, dealTimeline, getDealRow, type DealRow } from "./deals";
import { expireSession, mockCheckoutUrl, reuseOpenSession, stripe } from "./stripe";
import { sendMail } from "./mail";
import type { User } from "./session";

const RenewalInput = z.object({
  extra_days: z.number().int("Extra days must be a whole number.").min(1, "Add at least 1 extra day.").max(365, "A renewal can add at most 365 days."),
  price_cents: z.number({ error: "Add a price." }).int().min(100, "The price must be at least 1.").max(99_999_999, "The price can be at most 999,999.99."),
});

export async function closeOpenRenewals(dealId: string, userId?: string) {
  const open = db.prepare(`SELECT id, checkout_session_id FROM renewals WHERE deal_id = ? AND status = 'open'`).all(dealId) as { id: string; checkout_session_id: string | null }[];
  for (const r of open) {
    db.prepare(`UPDATE renewals SET status = 'cancelled' WHERE id = ?`).run(r.id);
    logEvent("renewal.cancelled", { dealId, userId });
    await expireSession(r.checkout_session_id);
  }
}

export async function createRenewal(user: User, dealId: string, raw: unknown) {
  const d = getDealRow(user, dealId);
  if (d.status !== "signed") throw new BadRequest("Only signed deals can be renewed.");
  const input = RenewalInput.parse(raw);
  await closeOpenRenewals(d.id, user.id);
  const t = token();
  const rid = id("ren");
  db.prepare(`INSERT INTO renewals (id, deal_id, token_hash, url_token, extra_days, price_cents, currency) VALUES (?,?,?,?,?,?,?)`).run(
    rid, d.id, sha256(t), t, input.extra_days, input.price_cents, d.currency
  );
  logEvent("renewal.created", { dealId: d.id, userId: user.id, data: input });
  return { id: rid, renewal_url: `${config.appUrl}/r/${t}` };
}

type RenewalRow = { id: string; deal_id: string; extra_days: number; price_cents: number; currency: string; status: string; paid_at: string | null; checkout_session_id: string | null };

export function renewalByToken(t: string) {
  const r = db.prepare(`SELECT * FROM renewals WHERE token_hash = ?`).get(sha256(t)) as RenewalRow | undefined;
  if (!r) throw new NotFound("This renewal link is not valid.");
  const d = db.prepare(`SELECT d.*, b.name brand_name FROM deals d JOIN brands b ON b.id = d.brand_id WHERE d.id = ?`).get(r.deal_id) as DealRow;
  const creator = db.prepare(`SELECT name FROM users WHERE id = ?`).get(d.user_id) as { name: string | null };
  return { renewal: r, deal: d, creatorName: creator.name, timeline: dealTimeline(d) };
}

export async function startRenewalCheckout(t: string) {
  const { renewal, deal } = renewalByToken(t);
  if (renewal.status !== "open" || deal.status === "cancelled") throw new BadRequest(renewal.status === "paid" ? "This renewal is already paid." : "This renewal is closed.");
  const back = `${config.appUrl}/r/${t}`;
  if (stripeMode() === "mock") return { url: mockCheckoutUrl("renewal", renewal.id, back) };
  const open = await reuseOpenSession(renewal.checkout_session_id);
  if (open) return open;
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{
      quantity: 1,
      price_data: {
        currency: renewal.currency,
        unit_amount: renewal.price_cents,
        product_data: { name: `${renewal.extra_days} more days: ${deal.title}`, description: `Usage rights renewal for ${deal.brand_name}` },
      },
    }],
    metadata: { kind: "renewal", renewal_id: renewal.id },
    success_url: `${back}?paid=1`,
    cancel_url: back,
  });
  db.prepare(`UPDATE renewals SET checkout_session_id = ? WHERE id = ?`).run(session.id, renewal.id);
  return { url: session.url! };
}

export async function markRenewalPaid(renewalId: string, payerEmail?: string | null) {
  const r = db.prepare(`SELECT * FROM renewals WHERE id = ?`).get(renewalId) as RenewalRow | undefined;
  if (!r || r.status === "paid") return;
  if (!db.prepare(`UPDATE renewals SET status = 'paid', paid_at = ?, payer_email = ? WHERE id = ? AND status = 'open'`).run(now(), payerEmail ?? null, r.id).changes)
    return logEvent("renewal.paid_closed", { dealId: r.deal_id, data: { renewal: r.id, payer: payerEmail ?? null } });
  db.prepare(`UPDATE deals SET reminded_at = NULL, updated_at = ? WHERE id = ?`).run(now(), r.deal_id);
  db.prepare(`UPDATE deal_links SET alerted_at = NULL WHERE deal_id = ?`).run(r.deal_id);
  logEvent("renewal.paid", { dealId: r.deal_id, data: { extra_days: r.extra_days, price_cents: r.price_cents } });
  const owner = db.prepare(`SELECT u.email, d.title FROM deals d JOIN users u ON u.id = d.user_id WHERE d.id = ?`).get(r.deal_id) as { email: string | null; title: string };
  if (owner.email) {
    await sendMail({
      to: owner.email,
      subject: `Renewal paid: ${owner.title}`,
      text: `Good news. The brand paid ${(r.price_cents / 100).toFixed(2)} ${r.currency.toUpperCase()} for ${r.extra_days} more days of "${owner.title}".\n\n${config.appUrl}/app/deals/${r.deal_id}`,
    }).catch((e) => console.error("[mail]", e));
  }
}

export async function declineRenewal(t: string) {
  const { renewal } = renewalByToken(t);
  if (renewal.status !== "open") return;
  db.prepare(`UPDATE renewals SET status = 'declined' WHERE id = ?`).run(renewal.id);
  logEvent("renewal.declined", { dealId: renewal.deal_id });
  await expireSession(renewal.checkout_session_id);
}

export function openRenewalCount(userId: string) {
  return (db.prepare(`SELECT COUNT(*) n FROM renewals r JOIN deals d ON d.id = r.deal_id WHERE d.user_id = ? AND r.status = 'open'`).get(userId) as { n: number }).n;
}
