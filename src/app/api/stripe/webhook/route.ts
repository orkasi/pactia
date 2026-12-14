import type Stripe from "stripe";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { stripe } from "@/lib/stripe";
import { markRenewalPaid } from "@/lib/renewals";
import { markFeePaid } from "@/lib/fees";
import { setFree, setPro } from "@/lib/billing";

export async function POST(req: Request) {
  if (!config.stripeSecretKey || !config.stripeWebhookSecret) return new Response("Stripe not configured", { status: 404 });
  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(raw, req.headers.get("stripe-signature") || "", config.stripeWebhookSecret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  const fresh = db.prepare(`INSERT OR IGNORE INTO stripe_events (id, type) VALUES (?, ?)`).run(event.id, event.type).changes > 0;
  if (!fresh) return Response.json({ received: true, duplicate: true });

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.metadata?.kind === "renewal" && s.payment_status === "paid" && s.metadata.renewal_id) {
          await markRenewalPaid(s.metadata.renewal_id, s.customer_details?.email);
        }
        if (s.metadata?.kind === "fee" && s.payment_status === "paid" && s.metadata.deal_id) {
          await markFeePaid(s.metadata.deal_id, s.customer_details?.email);
        }
        if (s.metadata?.kind === "pro" && s.metadata.user_id) {
          setPro(s.metadata.user_id, { subscriptionId: typeof s.subscription === "string" ? s.subscription : s.subscription?.id, customerId: typeof s.customer === "string" ? s.customer : s.customer?.id });
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = sub.metadata?.user_id;
        if (!userId) break;
        if (sub.status === "active" || sub.status === "trialing") setPro(userId, { subscriptionId: sub.id });
        else if (["canceled", "unpaid", "incomplete_expired"].includes(sub.status)) setFree(userId, sub.id);
        break;
      }
    }
  } catch (e) {
    db.prepare(`DELETE FROM stripe_events WHERE id = ?`).run(event.id);
    console.error("[stripe]", e);
    return new Response("Handler error", { status: 500 });
  }
  return Response.json({ received: true });
}
