import Stripe from "stripe";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, db } from "./db";
import { config, stripeMode } from "./config";
import { BadRequest } from "./deals";

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!config.stripeSecretKey) throw new Error("Stripe is not configured");
  client ??= new Stripe(config.stripeSecretKey);
  return client;
}

let localSecret: string | undefined;
function storedSecret() {
  if (localSecret) return localSecret;
  const file = path.join(DATA_DIR, ".secret");
  if (!fs.existsSync(file)) {
    const tmp = `${file}.${process.pid}.${crypto.randomUUID()}`;
    fs.writeFileSync(tmp, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
    try { fs.linkSync(tmp, file); } catch {}
    fs.unlinkSync(tmp);
  }
  return (localSecret = fs.readFileSync(file, "utf8"));
}
const mockSecret = () => process.env.APP_SECRET || storedSecret();

function mockSignature(kind: string, ref: string): string {
  return crypto.createHmac("sha256", mockSecret()).update(`${kind}:${ref}`).digest("base64url").slice(0, 32);
}

export function verifyMock(kind: string, ref: string, sig: string): boolean {
  if (stripeMode() !== "mock") return false;
  const a = Buffer.from(mockSignature(kind, ref));
  const b = Buffer.from(sig || "");
  return a.length === b.length && crypto.timingSafeEqual(a, b) && mockOpen(kind, ref);
}

function mockOpen(kind: string, ref: string) {
  if (kind === "fee") return !!db.prepare(`SELECT 1 FROM deals WHERE id = ? AND status = 'signed' AND fee_paid_at IS NULL`).get(ref);
  if (kind === "renewal") return !!db.prepare(`SELECT 1 FROM renewals WHERE id = ? AND status = 'open'`).get(ref);
  return true;
}

export async function reuseOpenSession(id: string | null) {
  if (!id) return null;
  const s = await stripe().checkout.sessions.retrieve(id).catch(() => null);
  if (s?.status === "complete") throw new BadRequest("This payment went through. It shows here within a minute.");
  return s?.status === "open" && s.url ? { url: s.url } : null;
}

export async function expireSession(id: string | null) {
  if (id && config.stripeSecretKey) await stripe().checkout.sessions.expire(id).catch(() => null);
}

export function mockCheckoutUrl(kind: "renewal" | "fee" | "pro" | "pro_year", ref: string, back: string): string {
  const q = new URLSearchParams({ kind, ref, sig: mockSignature(kind, ref), back });
  return `${config.appUrl}/mock-checkout?${q}`;
}
