import { handle } from "@/lib/api";
import { startFeeCheckout } from "@/lib/fees";
type Ctx = { params: Promise<{ token: string }> };
export const POST = handle(async (_r: Request, { params }: Ctx) => startFeeCheckout((await params).token));
