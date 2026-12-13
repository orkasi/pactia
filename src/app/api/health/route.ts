import { db } from "@/lib/db";
import { stripeMode } from "@/lib/config";
export const dynamic = "force-dynamic";
export function GET() {
  db.prepare("SELECT 1").get();
  return Response.json({ ok: true, stripe: stripeMode() });
}
