import { handle } from "@/lib/api";
import { declineRenewal } from "@/lib/renewals";
type Ctx = { params: Promise<{ token: string }> };
export const POST = handle(async (_r: Request, { params }: Ctx) => { await declineRenewal((await params).token); return { ok: true }; });
