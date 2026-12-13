import { NextResponse } from "next/server";
import { appleAuthUrl, appleEnabled } from "@/lib/apple";
import { config } from "@/lib/config";
export async function GET() {
  if (!appleEnabled()) return NextResponse.redirect(`${config.appUrl}/login`);
  return NextResponse.redirect(await appleAuthUrl());
}
