import { readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

const MOBILE_UA = /Mobi|Android|iPhone|iPod|Windows Phone/i;
const pages: Record<string, string> = {};
const page = (name: "desktop" | "mobile") => (pages[name] ??= readFileSync(join(process.cwd(), "public/landing", `${name}.html`), "utf8").replaceAll("%APP_URL%", config.appUrl));

export function GET(req: Request) {
  const v = new URL(req.url).searchParams.get("v");
  const mobile = v ? v === "m" : MOBILE_UA.test(req.headers.get("user-agent") ?? "") || req.headers.get("sec-ch-ua-mobile") === "?1";
  return new Response(page(mobile ? "mobile" : "desktop"), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", vary: "user-agent" },
  });
}
