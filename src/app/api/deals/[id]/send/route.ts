import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { sendDeal } from "@/lib/deals";
type Ctx = { params: Promise<{ id: string }> };
export const POST = handle(async (_r: Request, { params }: Ctx) => sendDeal(await currentUser(), (await params).id));
