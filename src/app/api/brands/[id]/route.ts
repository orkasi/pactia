import { handle, body } from "@/lib/api";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { BadRequest, BrandInput, NotFound, cleanHandle } from "@/lib/deals";
type Ctx = { params: Promise<{ id: string }> };
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const u = await currentUser(); const { id } = await params;
  const p = BrandInput.partial().parse(await body(req));
  const cur = db.prepare(`SELECT * FROM brands WHERE id = ? AND user_id = ?`).get(id, u.id) as Record<string, string | null> | undefined;
  if (!cur) throw new NotFound("Brand not found");
  db.prepare(`UPDATE brands SET name = ?, contact_email = ?, instagram = ?, tiktok = ?, website = ? WHERE id = ?`).run(
    p.name ?? cur.name, p.contact_email !== undefined ? p.contact_email : cur.contact_email,
    p.instagram !== undefined ? cleanHandle(p.instagram) : cur.instagram, p.tiktok !== undefined ? cleanHandle(p.tiktok) : cur.tiktok,
    p.website !== undefined ? p.website : cur.website, id);
  return db.prepare(`SELECT * FROM brands WHERE id = ?`).get(id);
});
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const u = await currentUser(); const { id } = await params;
  if (db.prepare(`SELECT 1 FROM deals WHERE brand_id = ? AND user_id = ?`).get(id, u.id)) throw new BadRequest("This brand still has deals.");
  const r = db.prepare(`DELETE FROM brands WHERE id = ? AND user_id = ?`).run(id, u.id);
  if (!r.changes) throw new NotFound("Brand not found");
  return { ok: true };
});
