import { handle, body } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { createDeal, listDeals } from "@/lib/deals";
export const GET = handle(async () => ({ deals: listDeals(await currentUser()) }));
export const POST = handle(async (req: Request) => createDeal(await currentUser(), await body(req)));
