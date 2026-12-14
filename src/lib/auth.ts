import { z } from "zod";
import { db, now } from "./db";
import { id, sha256, token } from "./ids";
import { config } from "./config";
import { sendMail } from "./mail";
import { dropSampleDeals } from "./sample";
import { currentUser, switchSessionUser, type User } from "./session";

const MagicInput = z.object({ email: z.email().max(200).toLowerCase() });

export async function requestMagicLink(raw: unknown) {
  const { email } = MagicInput.parse(raw);
  const recent = (db.prepare(`SELECT COUNT(*) n FROM magic_links WHERE email = ? AND expires_at > datetime('now')`).get(email) as { n: number }).n;
  if (recent >= 3) return { sent: true, dev_link: null as string | null };

  const requester = await currentUser().catch(() => null);
  const t = token();
  const expires = new Date(Date.now() + 15 * 60_000).toISOString().replace("T", " ").slice(0, 19);
  db.prepare(`INSERT INTO magic_links (token_hash, email, user_id, expires_at) VALUES (?,?,?,?)`).run(sha256(t), email, requester?.id ?? null, expires);
  const link = `${config.appUrl}/auth/verify?token=${t}`;
  await sendMail({ to: email, subject: "Your Pactia sign-in link", text: `Open this link to sign in to Pactia. It works for 15 minutes.\n\n${link}\n\nIf you didn't ask for this, you can ignore this email.` });
  return { sent: true, dev_link: config.showDevLinks ? link : null };
}

export async function verifyMagicLink(t: string): Promise<boolean> {
  const row = db.prepare(`SELECT * FROM magic_links WHERE token_hash = ?`).get(sha256(t)) as
    | { token_hash: string; email: string; user_id: string | null; expires_at: string; used_at: string | null }
    | undefined;
  if (!row || row.used_at || row.expires_at < now()) return false;
  db.prepare(`UPDATE magic_links SET used_at = ? WHERE token_hash = ?`).run(now(), row.token_hash);
  const clicker = await currentUser().catch(() => null);
  await signInWithEmail(row.email, clicker && !clicker.email && clicker.id === row.user_id ? clicker.id : null);
  return true;
}

export async function signInWithEmail(email: string, anonUserId: string | null, name?: string | null) {
  if (anonUserId) dropSampleDeals(anonUserId);
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email) as { id: string } | undefined;
  let userId: string;
  if (existing) {
    userId = existing.id;
    if (anonUserId && anonUserId !== existing.id) {
      const anon = db.prepare(`SELECT email FROM users WHERE id = ?`).get(anonUserId) as { email: string | null } | undefined;
      if (anon && !anon.email) {
        db.transaction(() => {
          db.prepare(`UPDATE brands SET user_id = ? WHERE user_id = ?`).run(existing.id, anonUserId);
          db.prepare(`UPDATE deals SET user_id = ? WHERE user_id = ?`).run(existing.id, anonUserId);
          db.prepare(`DELETE FROM users WHERE id = ?`).run(anonUserId);
        })();
      }
    }
  } else if (anonUserId && db.prepare(`SELECT 1 FROM users WHERE id = ? AND email IS NULL`).get(anonUserId)) {
    userId = anonUserId;
    db.prepare(`UPDATE users SET email = ? WHERE id = ?`).run(email, userId);
  } else {
    userId = id("usr");
    db.prepare(`INSERT INTO users (id, email) VALUES (?, ?)`).run(userId, email);
  }
  if (name) db.prepare(`UPDATE users SET name = COALESCE(name, ?) WHERE id = ?`).run(name.slice(0, 80), userId);
  await switchSessionUser(userId);
}

const ProfileInput = z.object({ name: z.string().trim().min(1).max(80) });

export function updateProfile(user: User, raw: unknown) {
  const { name } = ProfileInput.parse(raw);
  db.prepare(`UPDATE users SET name = ? WHERE id = ?`).run(name, user.id);
}
