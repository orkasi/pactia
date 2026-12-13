import { handle, body } from "@/lib/api";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { BrandInput, brandPageLinks, createBrand } from "@/lib/deals";
type B = { id: string; name: string; contact_email: string | null; instagram: string | null; tiktok: string | null; website: string | null };
export const GET = handle(async () => {
  const u = await currentUser();
  const rows = db.prepare(`SELECT id, name, contact_email, instagram, tiktok, website FROM brands WHERE user_id = ? ORDER BY name`).all(u.id) as B[];
  return { brands: rows.map((b) => ({ ...b, pages: brandPageLinks(b) })) };
});
export const POST = handle(async (req: Request) => createBrand(await currentUser(), BrandInput.parse(await body(req))));
