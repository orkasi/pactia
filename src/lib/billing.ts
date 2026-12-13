import { db } from "./db";
import { config, stripeMode } from "./config";
import { mockCheckoutUrl, stripe } from "./stripe";
import { isPro, type User } from "./session";
import { BadRequest } from "./deals";

type ProInterval = "month" | "year";

export async function startProCheckout(user: User, interval: ProInterval = "month") {
  if (!user.email) throw new BadRequest("Sign in first, so Pro stays with your account.");
  if (isPro(user)) throw new BadRequest("You're already on Pro.");
  const back = `${config.appUrl}/app/billing`;
  const yearly = interval === "year";
  if (stripeMode() === "mock") return { url: mockCheckoutUrl(yearly ? "pro_year" : "pro", user.id, back) };

  const s = stripe();
  let customer = user.stripe_customer_id;
  if (!customer) {
    const c = await s.customers.create({ email: user.email ?? undefined, metadata: { user_id: user.id } });
    customer = c.id;
    db.prepare(`UPDATE users SET stripe_customer_id = ? WHERE id = ?`).run(customer, user.id);
  }
  const priceId = yearly ? config.stripeProYearPriceId : config.stripeProPriceId;
  const line = priceId
    ? { price: priceId, quantity: 1 }
    : { quantity: 1, price_data: { currency: "usd", unit_amount: yearly ? config.proYearPriceCents : config.proPriceCents, recurring: { interval }, product_data: { name: "Pactia Pro" } } };
  const session = await s.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: user.id,
    line_items: [line],
    metadata: { kind: "pro", user_id: user.id },
    subscription_data: { metadata: { user_id: user.id } },
    success_url: `${back}?upgraded=1`,
    cancel_url: back,
  });
  return { url: session.url! };
}

export function setPro(userId: string, opts: { subscriptionId?: string | null; until?: string | null; customerId?: string | null }) {
  db.prepare(`UPDATE users SET plan = 'pro', stripe_subscription_id = COALESCE(?, stripe_subscription_id), stripe_customer_id = COALESCE(?, stripe_customer_id), pro_until = ? WHERE id = ?`)
    .run(opts.subscriptionId ?? null, opts.customerId ?? null, opts.until ?? null, userId);
}

export function setFree(userId: string, subscriptionId: string) {
  db.prepare(`UPDATE users SET plan = 'free', pro_until = NULL WHERE id = ? AND (stripe_subscription_id IS NULL OR stripe_subscription_id = ?)`).run(userId, subscriptionId);
}

export async function openBillingPortal(user: User) {
  if (stripeMode() === "mock" || !user.stripe_customer_id) return null;
  const p = await stripe().billingPortal.sessions.create({ customer: user.stripe_customer_id, return_url: `${config.appUrl}/app/billing` });
  return { url: p.url };
}
