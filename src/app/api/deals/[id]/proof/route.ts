import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { BadRequest, getDealRow } from "@/lib/deals";
type Ctx = { params: Promise<{ id: string }> };
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const d = getDealRow(await currentUser(), (await params).id);
  if (!d.signed_snapshot) throw new BadRequest("This deal is not signed yet.");
  if (new URL(req.url).searchParams.has("download")) {
    return new Response(d.signed_snapshot, {
      headers: { "content-type": "application/json", "content-disposition": `attachment; filename="pactia-signed-${d.id}.json"` },
    });
  }
  return { record: JSON.parse(d.signed_snapshot), hash: d.signed_hash };
});
