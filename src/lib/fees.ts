import { z } from "zod";
import { db, now } from "./db";
import { config, stripeMode } from "./config";
import { logEvent } from "./events";
import { BadRequest, NotFound, feeState, getDealRow, type DealRow } from "./deals";
import { mockCheckoutUrl, reuseOpenSession, stripe } from "./stripe";
import { sendMail } from "./mail";
import type { User } from "./session";

function dealByPayToken(t: string) {
  const d = db.prepare(`SELECT d.*, b.name brand_name FROM deals d JOIN brands b ON b.id = d.brand_id WHERE d.pay_token = ?`).get(t) as DealRow | undefined;
  if (!t || !d || (d.status !== "signed" && d.status !== "cancelled")) throw new NotFound("This payment link is not valid.");
  const creator = db.prepare(`SELECT name FROM users WHERE id = ?`).get(d.user_id) as { name: string | null };
  return { deal: d, creatorName: creator.name };
}

export function publicFee(t: string) {
  const { deal, creatorName } = dealByPayToken(t);
  const f = feeState(deal);
  return {
    title: deal.title, brand: deal.brand_name, creator: creatorName, fee_cents: deal.fee_cents, currency: deal.currency,
    due_date: f.fee_due_date, paid: !!deal.fee_paid_at, paid_at: deal.fee_paid_at, cancelled: deal.status === "cancelled",
  };
}

export async function startFeeCheckout(t: string) {
  const { deal } = dealByPayToken(t);
  if (deal.fee_paid_at) throw new BadRequest("This fee is already paid.");
  if (deal.status === "cancelled") throw new BadRequest("This deal was cancelled.");
  const back = `${config.appUrl}/p/${t}`;
  if (stripeMode() === "mock") return { url: mockCheckoutUrl("fee", deal.id, back) };
  const open = await reuseOpenSession(deal.fee_checkout_session_id);
  if (open) return open;
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{
      quantity: 1,
      price_data: { currency: deal.currency, unit_amount: deal.fee_cents, product_data: { name: deal.title, description: `Content fee, ${deal.brand_name}` } },
    }],
    metadata: { kind: "fee", deal_id: deal.id },
    success_url: `${back}?paid=1`,
    cancel_url: back,
  });
  db.prepare(`UPDATE deals SET fee_checkout_session_id = ? WHERE id = ?`).run(session.id, deal.id);
  return { url: session.url! };
}

export async function markFeePaid(dealId: string, payerEmail?: string | null) {
  const r = db.prepare(`UPDATE deals SET fee_paid_at = ?, fee_paid_via = 'card', fee_payer_email = ?, updated_at = ? WHERE id = ? AND fee_paid_at IS NULL`)
    .run(now(), payerEmail ?? null, now(), dealId);
  if (!r.changes) return logEvent("fee.paid_twice", { dealId, data: { payer: payerEmail ?? null } });
  logEvent("fee.paid", { dealId, data: { via: "card" } });
  const o = db.prepare(`SELECT u.email, d.title, d.fee_cents, d.currency FROM deals d JOIN users u ON u.id = d.user_id WHERE d.id = ?`).get(dealId) as { email: string | null; title: string; fee_cents: number; currency: string };
  if (o.email) {
    await sendMail({
      to: o.email,
      subject: `Fee paid: ${o.title}`,
      text: `The brand paid ${(o.fee_cents / 100).toFixed(2)} ${o.currency.toUpperCase()} for "${o.title}".\n\n${config.appUrl}/app/deals/${dealId}`,
    }).catch((e) => console.error("[mail]", e));
  }
}

const MarkInput = z.object({ paid: z.boolean() });

export function setFeePaid(user: User, dealId: string, raw: unknown) {
  const { paid } = MarkInput.parse(raw);
  const d = getDealRow(user, dealId);
  if (d.status !== "signed" || !d.fee_cents) throw new BadRequest("Only signed deals with a fee can be marked as paid.");
  if (paid && !d.fee_paid_at) {
    db.prepare(`UPDATE deals SET fee_paid_at = ?, fee_paid_via = 'marked', updated_at = ? WHERE id = ?`).run(now(), now(), d.id);
    logEvent("fee.paid", { dealId: d.id, userId: user.id, data: { via: "marked" } });
  }
  if (!paid && d.fee_paid_at) {
    if (d.fee_paid_via === "card") throw new BadRequest("A card payment can't be undone here.");
    db.prepare(`UPDATE deals SET fee_paid_at = NULL, fee_paid_via = NULL, updated_at = ? WHERE id = ?`).run(now(), d.id);
    logEvent("fee.unmarked", { dealId: d.id, userId: user.id });
  }
  return { ok: true };
}
