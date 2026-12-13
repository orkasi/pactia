import { NextResponse, type NextRequest } from "next/server";
import { googleUser } from "@/lib/google";
import { signInWithEmail } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import { config } from "@/lib/config";
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  try {
    const g = await googleUser(q.get("code"), q.get("state"));
    const anon = await currentUser().catch(() => null);
    await signInWithEmail(g.email, anon && !anon.email ? anon.id : null, g.name);
    return NextResponse.redirect(`${config.appUrl}/app?signed_in=1`);
  } catch {
    return NextResponse.redirect(`${config.appUrl}/login?error=google`);
  }
}
