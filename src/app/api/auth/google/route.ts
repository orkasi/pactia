import { NextResponse } from "next/server";
import { googleAuthUrl, googleEnabled } from "@/lib/google";
import { config } from "@/lib/config";
export async function GET() {
  if (!googleEnabled()) return NextResponse.redirect(`${config.appUrl}/login`);
  return NextResponse.redirect(await googleAuthUrl());
}
