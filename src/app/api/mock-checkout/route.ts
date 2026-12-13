import { NextResponse } from "next/server";
import { body } from "@/lib/api";
import { verifyMock } from "@/lib/stripe";
import { markRenewalPaid } from "@/lib/renewals";
import { markFeePaid } from "@/lib/fees";
import { setPro } from "@/lib/billing";
import { config } from "@/lib/config";

export async function POST(req: Request) {
  const b = (await body(req)) as Record<string, string>;
  if (!verifyMock(b.kind, b.ref, b.sig)) return new Response("Invalid checkout", { status: 400 });
  if (b.kind === "renewal") await markRenewalPaid(b.ref, b.email || null);
  if (b.kind === "fee") await markFeePaid(b.ref, b.email || null);
  if (b.kind === "pro" || b.kind === "pro_year") setPro(b.ref, {});
  const home = new URL(config.appUrl);
  let u = home;
  try { const t = new URL(b.back || "", home); if (t.origin === home.origin) u = t; } catch {}
  u.searchParams.set(b.kind.startsWith("pro") ? "upgraded" : "paid", "1");
  return NextResponse.redirect(u, 303);
}
