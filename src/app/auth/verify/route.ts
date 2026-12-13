import { NextResponse, type NextRequest } from "next/server";
import { verifyMagicLink } from "@/lib/auth";
import { config } from "@/lib/config";
export async function GET(req: NextRequest) {
  const ok = await verifyMagicLink(req.nextUrl.searchParams.get("token") || "");
  return NextResponse.redirect(`${config.appUrl}/app${ok ? "?signed_in=1" : "?link=expired"}`);
}
