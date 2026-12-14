import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { csv } from "@/lib/exports";
export const GET = handle(async () => new Response(csv(await currentUser()), {
  headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="pactia-deals-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
}));
