import { handle, body, clientIp } from "@/lib/api";
import { dealBySignToken, feeState, markOpened, signDeal } from "@/lib/deals";
import { sessionUserId } from "@/lib/session";
type Ctx = { params: Promise<{ token: string }> };
export const GET = handle(async (_r: Request, { params }: Ctx) => {
  const { deal, terms, timeline } = dealBySignToken((await params).token);
  markOpened(deal.id, await sessionUserId());
  const fee = feeState(deal);
  return { status: deal.status, terms, end_date: timeline.end_date, signed_at: deal.signed_at, signer_name: deal.signer_name, fee_paid: !!fee.fee_paid_at, fee_due_date: fee.fee_due_date, pay_url: fee.pay_url };
});
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const b = (await body(req)) as Record<string, unknown>;
  if (b.agree === "on" || b.agree === "true") b.agree = true;
  return signDeal((await params).token, b, { ip: clientIp(req), userAgent: req.headers.get("user-agent") });
});
