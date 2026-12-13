import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { getDeal } from "@/lib/deals";
import { removeLink } from "@/lib/links";
type Ctx = { params: Promise<{ id: string; linkId: string }> };
export const DELETE = handle(async (_r: Request, { params }: Ctx) => {
  const u = await currentUser(); const { id, linkId } = await params;
  removeLink(u, id, linkId);
  return getDeal(u, id);
});
