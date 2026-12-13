import { config } from "@/lib/config";
import { runJobs } from "@/lib/jobs";
import { timingSafeEqual } from "node:crypto";
export const dynamic = "force-dynamic";
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(req: Request) {
  if (!config.cronSecret || !same(req.headers.get("x-cron-secret") || "", config.cronSecret)) return new Response("Forbidden", { status: 403 });
  return Response.json(await runJobs());
}
