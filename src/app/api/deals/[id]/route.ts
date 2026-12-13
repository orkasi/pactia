import { handle, body } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { cancelDeal, deleteDeal, getDeal, updateDeal } from "@/lib/deals";
import { closeOpenRenewals } from "@/lib/renewals";
import { expireSession } from "@/lib/stripe";
type Ctx = { params: Promise<{ id: string }> };
export const GET = handle(async (_r: Request, { params }: Ctx) => getDeal(await currentUser(), (await params).id));
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const u = await currentUser(); const { id } = await params; const b = (await body(req)) as Record<string, unknown>;
  if (b.status === "cancelled") {
    const d = cancelDeal(u, id);
    await closeOpenRenewals(id, u.id);
    if (!d.fee_paid_at) await expireSession(d.fee_checkout_session_id);
    return getDeal(u, id);
  }
  return updateDeal(u, id, b);
});
export const DELETE = handle(async (_r: Request, { params }: Ctx) => { deleteDeal(await currentUser(), (await params).id); return { ok: true }; });
