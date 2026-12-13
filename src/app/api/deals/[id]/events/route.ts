import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { getDealRow } from "@/lib/deals";
import { dealEvents } from "@/lib/events";
type Ctx = { params: Promise<{ id: string }> };
export const GET = handle(async (_r: Request, { params }: Ctx) => {
  const d = getDealRow(await currentUser(), (await params).id);
  return { events: dealEvents(d.id) };
});
