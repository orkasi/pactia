import { NextResponse } from "next/server";
import { appleName } from "@/lib/apple";
import { config } from "@/lib/config";
export async function POST(req: Request) {
  const f = await req.formData();
  const q = new URLSearchParams();
  for (const k of ["code", "state"]) { const v = f.get(k); if (typeof v === "string") q.set(k, v); }
  const name = appleName(typeof f.get("user") === "string" ? (f.get("user") as string) : null);
  if (name) q.set("name", name);
  return NextResponse.redirect(`${config.appUrl}/api/auth/apple/finish?${q}`, 303);
}
