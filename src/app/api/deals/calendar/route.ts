import { handle } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { calendar } from "@/lib/exports";
export const GET = handle(async () => new Response(calendar(await currentUser()), {
  headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="pactia-deals.ics"', "cache-control": "no-store" },
}));
