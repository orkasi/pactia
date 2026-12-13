import { handle, body } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { getDeal } from "@/lib/deals";
import { addLink, checkLink } from "@/lib/links";
import { db } from "@/lib/db";
type Ctx = { params: Promise<{ id: string }> };
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const u = await currentUser(); const { id } = await params;
  const lid = addLink(u, id, await body(req));
  const l = db.prepare(`SELECT id, deal_id, url, kind, platform, state, alerted_at FROM deal_links WHERE id = ?`).get(lid) as Parameters<typeof checkLink>[0];
  await checkLink(l);
  return getDeal(u, id);
});
