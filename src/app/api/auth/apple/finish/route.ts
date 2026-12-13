import { NextResponse, type NextRequest } from "next/server";
import { appleUser } from "@/lib/apple";
import { signInWithEmail } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import { config } from "@/lib/config";
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  try {
    const a = await appleUser(q.get("code"), q.get("state"));
    const anon = await currentUser().catch(() => null);
    await signInWithEmail(a.email, anon && !anon.email ? anon.id : null, q.get("name"));
    return NextResponse.redirect(`${config.appUrl}/app?signed_in=1`);
  } catch {
    return NextResponse.redirect(`${config.appUrl}/login?error=apple`);
  }
}
