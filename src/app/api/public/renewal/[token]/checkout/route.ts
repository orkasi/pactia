import { handle } from "@/lib/api";
import { startRenewalCheckout } from "@/lib/renewals";
type Ctx = { params: Promise<{ token: string }> };
export const POST = handle(async (_r: Request, { params }: Ctx) => startRenewalCheckout((await params).token));
