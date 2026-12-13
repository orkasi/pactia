import { handle, body } from "@/lib/api";
import { currentUser, isPro } from "@/lib/session";
import { activeDealCount } from "@/lib/deals";
import { openRenewalCount } from "@/lib/renewals";
import { updateProfile } from "@/lib/auth";
import { config, stripeMode } from "@/lib/config";

async function me() {
  const u = await currentUser();
  return {
    id: u.id, email: u.email, name: u.name, plan: isPro(u) ? "pro" : "free",
    deals_used: activeDealCount(u.id), deal_limit: isPro(u) ? null : config.freeDealLimit,
    open_renewals: openRenewalCount(u.id), payments: stripeMode(), subscribed: !!u.stripe_customer_id,
  };
}
export const GET = handle(me);
export const PATCH = handle(async (req: Request) => { updateProfile(await currentUser(), await body(req)); return me(); });
