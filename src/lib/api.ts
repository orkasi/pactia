import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./session";
import { BadRequest, LimitError, NotFound } from "./deals";

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<unknown> | unknown) {
  return async (...args: A) => {
    try {
      const out = await fn(...args);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
      if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
      if (e instanceof NotFound) return NextResponse.json({ error: e.message }, { status: 404 });
      if (e instanceof LimitError) return NextResponse.json({ error: e.message, code: "plan_limit" }, { status: 402 });
      if (e instanceof BadRequest) return NextResponse.json({ error: e.message }, { status: 400 });
      console.error(e);
      if ((e as { type?: string })?.type?.startsWith("Stripe")) return NextResponse.json({ error: "Couldn't reach the payment service. Try again in a minute." }, { status: 502 });
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}

export async function body(req: Request): Promise<unknown> {
  const ct = req.headers.get("content-type") || "";
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  if (ct.includes("application/json")) return obj(await req.json().catch(() => ({})));
  if (ct.includes("form")) return Object.fromEntries((await req.formData().catch(() => new FormData())).entries());
  return {};
}

export function clientIp(req: Request): string | null {
  return req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || null;
}
