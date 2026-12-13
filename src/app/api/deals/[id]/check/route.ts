import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { getDeal } from "@/lib/deals";
import { checkDealLinks } from "@/lib/links";
type Ctx = { params: Promise<{ id: string }> };
export const POST = handle(async (_r: Request, { params }: Ctx) => {
  const u = await currentUser(); const { id } = await params;
  await checkDealLinks(u, id);
  return getDeal(u, id);
});
