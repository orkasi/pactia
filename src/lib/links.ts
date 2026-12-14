import { z } from "zod";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { db, now } from "./db";
import { id } from "./ids";
import { config } from "./config";
import { logEvent } from "./events";
import { BadRequest, dealTimeline, getDealRow, type DealRow } from "./deals";
import { sendMail } from "./mail";
import type { User } from "./session";

const LinkInput = z.object({
  url: z.url().max(500),
  kind: z.enum(["creator_post", "brand_post", "ad"]).default("creator_post"),
});

const onDomain = (h: string, d: string) => h === d || h.endsWith("." + d);

function detectPlatform(url: string): string {
  const h = new URL(url).hostname.toLowerCase();
  if (onDomain(h, "instagram.com")) return "instagram";
  if (onDomain(h, "tiktok.com")) return "tiktok";
  if (onDomain(h, "youtube.com") || h === "youtu.be") return "youtube";
  if (onDomain(h, "facebook.com") || h === "fb.watch") return "facebook";
  return "other";
}

const PRIVATE = /^(0\.|10\.|127\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|192\.0\.0\.|198\.1[89]\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|2(2[4-9]|[3-5]\d)\.|::1$|::$|f[cdf]|fe80:|::ffff:|64:ff9b:)/i;

async function isPublicHost(host: string) {
  const h = host.replace(/^\[|\]$/g, "");
  const ips = isIP(h) ? [h] : (await lookup(h, { all: true }).catch(() => [])).map((a) => a.address);
  return ips.length > 0 && ips.every((ip) => !PRIVATE.test(ip));
}

async function fetchPublic(url: string, hops = 5): Promise<Response | null> {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol) || !(await isPublicHost(u.hostname))) return null;
  const res = await fetchWithTimeout(url, 8000, { redirect: "manual" });
  const next = res.headers.get("location");
  if (res.status >= 300 && res.status < 400 && next) return hops ? fetchPublic(new URL(next, url).href, hops - 1) : null;
  return res;
}

export function addLink(user: User, dealId: string, raw: unknown) {
  const d = getDealRow(user, dealId);
  const input = LinkInput.parse(raw);
  const u = new URL(input.url);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new BadRequest("Only web links are allowed.");
  const count = (db.prepare(`SELECT COUNT(*) n FROM deal_links WHERE deal_id = ?`).get(d.id) as { n: number }).n;
  if (count >= 20) throw new BadRequest("A deal can hold up to 20 links.");
  const lid = id("lnk");
  db.prepare(`INSERT INTO deal_links (id, deal_id, url, kind, platform) VALUES (?,?,?,?,?)`).run(lid, d.id, input.url, input.kind, detectPlatform(input.url));
  logEvent("link.added", { dealId: d.id, userId: user.id, data: { url: input.url } });
  return lid;
}

export function removeLink(user: User, dealId: string, linkId: string) {
  const d = getDealRow(user, dealId);
  const r = db.prepare(`DELETE FROM deal_links WHERE id = ? AND deal_id = ?`).run(linkId, d.id);
  if (r.changes) logEvent("link.removed", { dealId: d.id, userId: user.id });
}

type CheckResult = { state: "live" | "removed" | "unknown"; title?: string | null };

async function fetchWithTimeout(url: string, ms = 8000, init?: RequestInit) {
  return fetch(url, { redirect: "follow", ...init, signal: AbortSignal.timeout(ms), headers: { "user-agent": "PactiaLinkCheck/1.0", ...(init?.headers || {}) } });
}

async function viaOembed(endpoint: string): Promise<CheckResult> {
  const res = await fetchWithTimeout(endpoint);
  if (res.ok) {
    const j = (await res.json().catch(() => ({}))) as { title?: string };
    return { state: "live", title: j.title ?? null };
  }
  if (res.status === 400 || res.status === 404 || res.status === 410) return { state: "removed" };
  return { state: "unknown" };
}

async function checkUrl(url: string, platform: string): Promise<CheckResult> {
  const enc = encodeURIComponent(url);
  try {
    switch (platform) {
      case "tiktok":
        return await viaOembed(`https://www.tiktok.com/oembed?url=${enc}`);
      case "youtube":
        return await viaOembed(`https://www.youtube.com/oembed?format=json&url=${enc}`);
      case "instagram":
      case "facebook": {
        const kind = platform === "instagram" ? "instagram_oembed" : /\/(videos|watch|reel)|fb\.watch/.test(url) ? "oembed_video" : "oembed_post";
        const token = config.metaOembedToken ? `&access_token=${encodeURIComponent(config.metaOembedToken)}` : "";
        const res = await fetchWithTimeout(`https://graph.facebook.com/v25.0/${kind}?url=${enc}&omitscript=true${token}`);
        return { state: res.ok ? "live" : res.status === 404 || res.status === 410 ? "removed" : "unknown" };
      }
      default: {
        const res = await fetchPublic(url);
        if (!res) return { state: "unknown" };
        if (res.ok) return { state: "live" };
        if (res.status === 404 || res.status === 410) return { state: "removed" };
        return { state: "unknown" };
      }
    }
  } catch {
    return { state: "unknown" };
  }
}

type LinkRow = { id: string; deal_id: string; url: string; kind: string; platform: string | null; state: string; alerted_at: string | null };

async function alertIfAfterEnd(link: LinkRow) {
  if (link.kind === "creator_post" || link.alerted_at) return;
  const d = db.prepare(`SELECT d.*, b.name brand_name, u.email owner_email FROM deals d JOIN brands b ON b.id = d.brand_id JOIN users u ON u.id = d.user_id WHERE d.id = ?`).get(link.deal_id) as DealRow & { owner_email: string | null };
  const t = dealTimeline(d);
  if (t.phase !== "ended") return;
  const claimed = db.prepare(`UPDATE deal_links SET alerted_at = ? WHERE id = ? AND alerted_at IS NULL`).run(now(), link.id);
  if (claimed.changes === 0) return;
  logEvent("link.after_end", { dealId: d.id, data: { url: link.url } });
  if (d.owner_email) await sendMail({
    to: d.owner_email,
    subject: `${d.brand_name} is still using your video`,
    text: `Your license with ${d.brand_name} for "${d.title}" ended on ${t.end_date}, but this is still live:\n${link.url}\n\nAsk them to renew:\n${config.appUrl}/app/deals/${d.id}`,
  }).catch((e) => console.error("[mail]", e));
}

export async function checkLink(link: LinkRow) {
  const r = await checkUrl(link.url, link.platform || detectPlatform(link.url));
  const t = now();
  if (r.state === "unknown") {
    db.prepare(`UPDATE deal_links SET last_checked_at = ?, state = CASE WHEN state = 'unchecked' THEN 'unknown' ELSE state END WHERE id = ?`).run(t, link.id);
    return r;
  }
  if (r.state === "live") {
    db.prepare(`UPDATE deal_links SET state = 'live', title = COALESCE(?, title), last_checked_at = ?, went_live_at = COALESCE(went_live_at, ?), removed_at = NULL WHERE id = ?`).run(r.title ?? null, t, t, link.id);
    if (link.state !== "live") logEvent("link.live", { dealId: link.deal_id, data: { url: link.url } });
    await alertIfAfterEnd(link);
  } else {
    db.prepare(`UPDATE deal_links SET state = 'removed', last_checked_at = ?, removed_at = COALESCE(removed_at, ?) WHERE id = ?`).run(t, t, link.id);
    if (link.state !== "removed") logEvent("link.down", { dealId: link.deal_id, data: { url: link.url } });
  }
  return r;
}

export async function checkDealLinks(user: User, dealId: string) {
  const d = getDealRow(user, dealId);
  if (d.sample) return;
  const links = db.prepare(`SELECT id, deal_id, url, kind, platform, state, alerted_at FROM deal_links WHERE deal_id = ?`).all(d.id) as LinkRow[];
  for (const l of links) await checkLink(l);
}

export function linksDue(limit = 200): LinkRow[] {
  return db.prepare(
    `SELECT l.id, l.deal_id, l.url, l.kind, l.platform, l.state, l.alerted_at FROM deal_links l JOIN deals d ON d.id = l.deal_id
     WHERE d.status = 'signed' AND d.sample = 0 AND (l.last_checked_at IS NULL OR l.last_checked_at < datetime('now', ?))
     ORDER BY l.last_checked_at IS NOT NULL, l.last_checked_at LIMIT ?`
  ).all(`-${config.linkCheckHours} hours`, limit) as LinkRow[];
}
