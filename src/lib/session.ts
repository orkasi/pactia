import { cookies } from "next/headers";
import { db, now } from "./db";
import { id, sha256, token } from "./ids";
import { config } from "./config";

export const SESSION_COOKIE = "pactia_sid";

export type User = {
  id: string;
  email: string | null;
  name: string | null;
  plan: "free" | "pro";
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  pro_until: string | null;
  tz: string | null;
  created_at: string;
};

export class AuthError extends Error {}

function validTz(v?: string): string | null {
  if (!v || v.length > 64) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: v }); return v; } catch { return null; }
}

export async function currentUser(): Promise<User> {
  const jar = await cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (!sid || sid.length < 20) throw new AuthError("No session");
  const hash = sha256(sid);

  const found = db
    .prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`)
    .get(hash) as User | undefined;
  const tz = validTz(jar.get("tz")?.value);
  if (found) {
    db.prepare(`UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?`).run(now(), hash);
    if (tz && tz !== found.tz) db.prepare(`UPDATE users SET tz = ? WHERE id = ?`).run(tz, found.id);
    return found;
  }

  const userId = id("usr");
  db.transaction(() => {
    db.prepare(`INSERT INTO users (id, tz) VALUES (?, ?)`).run(userId, tz);
    db.prepare(`INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)`).run(hash, userId);
  })();
  return db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as User;
}

export async function sessionUserId(): Promise<string | null> {
  const sid = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sid) return null;
  return (db.prepare(`SELECT user_id FROM sessions WHERE token_hash = ?`).get(sha256(sid)) as { user_id: string } | undefined)?.user_id ?? null;
}

export async function switchSessionUser(userId: string): Promise<void> {
  const jar = await cookies();
  const old = jar.get(SESSION_COOKIE)?.value;
  const sid = token();
  db.transaction(() => {
    if (old) db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(sha256(old));
    db.prepare(`INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)`).run(sha256(sid), userId);
  })();
  jar.set(SESSION_COOKIE, sid, { httpOnly: true, sameSite: "lax", secure: config.appUrl.startsWith("https:"), path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (sid) db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(sha256(sid));
  jar.delete(SESSION_COOKIE);
}

export function isPro(u: User): boolean {
  if (u.email && config.proEmails.includes(u.email.toLowerCase())) return true;
  if (u.plan !== "pro") return false;
  return !u.pro_until || u.pro_until > now();
}
