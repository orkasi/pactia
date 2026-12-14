import { z } from "zod";
import { db, now } from "./db";
import { id, sha256, token } from "./ids";
import { config } from "./config";
import { isPro, type User } from "./session";
import { logEvent } from "./events";
import { sendMail } from "./mail";

const USAGE_TYPES = ["organic", "paid_ads", "whitelisting", "spark"] as const;
export const PLATFORMS = ["instagram", "tiktok", "youtube", "facebook", "other"] as const;
const PAY_METHODS = ["card", "transfer", "other"] as const;
export const CURRENCIES = ["usd", "eur", "gbp", "cad", "aud", "try", "chf", "sek", "nok", "dkk", "pln", "nzd"] as const;

export class LimitError extends Error {}
export class NotFound extends Error {}
export class BadRequest extends Error {}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((s) => { const d = new Date(s + "T00:00:00Z"); return !isNaN(+d) && d.toISOString().startsWith(s); }, "Not a real date")
  .refine((s) => s >= "2000-01-01" && s <= "2100-12-31", "Pick a date between 2000 and 2100.");
const amount = (what: string) => z.number().int().min(0, `${what} can't be below 0.`).max(99_999_999, `${what} can be at most 999,999.99.`);
const httpUrl = z.url({ protocol: /^https?$/ }).max(300);

export const BrandInput = z.object({
  name: z.string().trim().min(1, "Add the brand's name.").max(80, "Keep the brand's name under 80 characters."),
  contact_email: z.email().max(200).nullish(),
  instagram: z.string().trim().max(60).nullish(),
  tiktok: z.string().trim().max(60).nullish(),
  website: httpUrl.nullish(),
});

const DealFields = z.object({
  brand_id: z.string().optional(),
  title: z.string().trim().min(1, "Add what you made.").max(120, "Keep what you made under 120 characters."),
  usage_type: z.enum(USAGE_TYPES),
  platforms: z.array(z.enum(PLATFORMS)).max(5).transform((a) => [...new Set(a)]),
  start_date: isoDate,
  usage_days: z.number().int("Usage days must be a whole number.").min(1, "Usage must last at least 1 day.").max(3650, "Usage can last at most 3650 days (10 years)."),
  fee_cents: amount("The fee"),
  renewal_cents: amount("The renewal price").min(100, "The renewal price must be at least 1, or leave it empty.").nullish(),
  currency: z.string().toLowerCase().pipe(z.enum(CURRENCIES)),
  remind_days: z.number().int("Reminder days must be a whole number.").min(0, "Reminder days can't be below 0.").max(90, "The reminder can be at most 90 days before the end."),
  notes: z.string().max(2000).nullish(),
  pay_method: z.enum(PAY_METHODS).nullish(),
  pay_details: z.string().trim().max(500).nullish(),
  pay_within_days: z.number().int("Payment days must be a whole number.").min(0, "Payment days can't be below 0.").max(180, "The brand can have at most 180 days to pay.").nullish(),
});
const DealInput = DealFields.partial({ platforms: true, fee_cents: true, currency: true, remind_days: true }).extend({ brand: BrandInput.optional() });
const DealPatch = DealFields.partial();
const DEAL_DEFAULTS = { platforms: [] as string[], fee_cents: 0, currency: "usd" as const, remind_days: 7 };
const remindFits = (remind: number, days: number) => {
  if (remind > days) throw new BadRequest(`The reminder can be at most ${days} days before the end, the length of the deal.`);
};
const needsDetails = (m?: string | null, d?: string | null) => (m === "transfer" || m === "other") && !d?.trim();

export type DealRow = {
  id: string; user_id: string; brand_id: string; title: string; usage_type: string; platforms: string;
  start_date: string; usage_days: number; fee_cents: number; renewal_cents: number | null; currency: string;
  remind_days: number; notes: string | null; status: string; sent_at: string | null; signed_at: string | null;
  signer_name: string | null; signer_email: string | null; signed_hash: string | null; reminded_at: string | null; opened_at: string | null; signed_snapshot?: string | null;
  created_at: string; updated_at: string; brand_name?: string; sample?: number; cover?: string | null; sign_token_hash?: string | null;
  pay_method: string | null; pay_details: string | null; pay_within_days: number | null; pay_token: string | null;
  fee_paid_at: string | null; fee_paid_via: string | null; fee_checkout_session_id: string | null;
};

const DAY = 86_400_000;

const iso = (d: Date) => d.toISOString().slice(0, 10);

function userToday(userId: string): string {
  const tz = (db.prepare(`SELECT tz FROM users WHERE id = ?`).get(userId) as { tz: string | null } | undefined)?.tz;
  return tz ? new Date().toLocaleDateString("en-CA", { timeZone: tz }) : iso(new Date());
}

export function dealTimeline(deal: DealRow, today = userToday(deal.user_id)) {
  const paid = db.prepare(`SELECT extra_days, paid_at FROM renewals WHERE deal_id = ? AND status = 'paid' ORDER BY paid_at`).all(deal.id) as { extra_days: number; paid_at: string }[];
  const start = Date.parse(deal.start_date + "T00:00:00Z");
  let endMs = start + deal.usage_days * DAY;
  for (const r of paid) endMs = Math.max(endMs, Date.parse(r.paid_at.slice(0, 10) + "T00:00:00Z")) + r.extra_days * DAY;
  const extra = paid.reduce((n, r) => n + r.extra_days, 0);
  const totalDays = Math.round((endMs - start) / DAY);
  const end = new Date(endMs);
  const daysLeft = Math.ceil((end.getTime() - Date.parse(today + "T00:00:00Z")) / DAY);
  let phase: "draft" | "not_started" | "active" | "ending" | "ended" | "cancelled";
  if (deal.status === "cancelled") phase = "cancelled";
  else if (deal.status === "draft" || deal.status === "sent") phase = "draft";
  else if (Date.parse(today + "T00:00:00Z") < start) phase = "not_started";
  else if (daysLeft <= 0) phase = "ended";
  else if (daysLeft <= deal.remind_days) phase = "ending";
  else phase = "active";
  return { end_date: iso(end), days_left: daysLeft, extra_days: extra, total_days: totalDays, phase };
}

function brandOwned(userId: string, brandId: string) {
  const b = db.prepare(`SELECT id FROM brands WHERE id = ? AND user_id = ?`).get(brandId, userId);
  if (!b) throw new NotFound("Brand not found");
}

export function createBrand(user: User, input: z.infer<typeof BrandInput>) {
  const bid = id("brd");
  db.prepare(`INSERT INTO brands (id, user_id, name, contact_email, instagram, tiktok, website) VALUES (?,?,?,?,?,?,?)`).run(
    bid, user.id, input.name, input.contact_email ?? null, cleanHandle(input.instagram), cleanHandle(input.tiktok), input.website ?? null
  );
  return db.prepare(`SELECT * FROM brands WHERE id = ?`).get(bid);
}

export function cleanHandle(h?: string | null): string | null {
  if (!h) return null;
  const m = h.trim().match(/(?:instagram\.com|tiktok\.com)\/@?([\w.]+)/i);
  return (m ? m[1] : h.trim().replace(/^@/, "")) || null;
}

function brandPageLinks(b: { name: string; instagram: string | null; tiktok: string | null; website: string | null }) {
  const q = encodeURIComponent(b.name);
  const out: { label: string; url: string }[] = [];
  if (b.instagram) out.push({ label: "Instagram", url: `https://www.instagram.com/${b.instagram}/` });
  if (b.tiktok) out.push({ label: "TikTok", url: `https://www.tiktok.com/@${b.tiktok}` });
  out.push({ label: "Meta Ad Library", url: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=${q}&search_type=keyword_unordered` });
  out.push({ label: "TikTok ad library", url: `https://library.tiktok.com/ads?region=all&adv_name=${q}` });
  if (b.website) out.push({ label: "Website", url: b.website });
  return out;
}

type BrandRow = { id: string; name: string; contact_email: string | null; instagram: string | null; tiktok: string | null; website: string | null };

export function listBrands(user: User) {
  const rows = db.prepare(`SELECT id, name, contact_email, instagram, tiktok, website FROM brands WHERE user_id = ? ORDER BY name`).all(user.id) as BrandRow[];
  return rows.map((b) => ({ ...b, pages: brandPageLinks(b) }));
}

export type Brand = ReturnType<typeof listBrands>[number];

export function activeDealCount(userId: string): number {
  return (db.prepare(`SELECT COUNT(*) n FROM deals WHERE user_id = ? AND status != 'cancelled' AND sample = 0`).get(userId) as { n: number }).n;
}

function checkLimit(user: User) {
  if (!isPro(user) && activeDealCount(user.id) >= config.freeDealLimit) {
    throw new LimitError(`The free plan covers ${config.freeDealLimit} deals. Upgrade to Pro for unlimited deals.`);
  }
}

export function createDeal(user: User, raw: unknown) {
  const input = { ...DEAL_DEFAULTS, ...DealInput.parse(raw) };
  remindFits(input.remind_days, input.usage_days);
  if (needsDetails(input.pay_method, input.pay_details)) throw new BadRequest("Add how the brand should pay you, for example your bank details.");
  checkLimit(user);
  let brandId = input.brand_id;
  if (!brandId) {
    if (!input.brand) throw new BadRequest("brand_id or brand is required");
    brandId = (createBrand(user, input.brand) as { id: string }).id;
  } else brandOwned(user.id, brandId);

  const did = id("deal");
  db.prepare(
    `INSERT INTO deals (id, user_id, brand_id, title, usage_type, platforms, start_date, usage_days, fee_cents, renewal_cents, currency, remind_days, notes, pay_method, pay_details, pay_within_days)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(did, user.id, brandId, input.title, input.usage_type, JSON.stringify(input.platforms), input.start_date, input.usage_days,
    input.fee_cents, input.renewal_cents ?? null, input.currency, input.remind_days, input.notes ?? null,
    ...(input.fee_cents > 0 ? [input.pay_method ?? null, input.pay_details || null, input.pay_within_days ?? null] : [null, null, null]));
  logEvent("deal.created", { dealId: did, userId: user.id });
  return getDeal(user, did);
}

export function getDealRow(user: User, dealId: string): DealRow {
  const d = db.prepare(`SELECT d.*, b.name brand_name FROM deals d JOIN brands b ON b.id = d.brand_id WHERE d.id = ? AND d.user_id = ?`).get(dealId, user.id) as DealRow | undefined;
  if (!d) throw new NotFound("Deal not found");
  return d;
}

type DealLink = { id: string; url: string; kind: string; platform: string | null; state: string; title: string | null; last_checked_at: string | null; went_live_at: string | null; removed_at: string | null };

export type Deal = ReturnType<typeof serializeDeal>;

function serializeDeal(d: DealRow) {
  const brand = db.prepare(`SELECT id, name, contact_email, instagram, tiktok, website FROM brands WHERE id = ?`).get(d.brand_id) as {
    id: string; name: string; contact_email: string | null; instagram: string | null; tiktok: string | null; website: string | null;
  };
  const links = db.prepare(`SELECT id, url, kind, platform, state, title, last_checked_at, went_live_at, removed_at FROM deal_links WHERE deal_id = ? ORDER BY created_at`).all(d.id) as DealLink[];
  const timeline = dealTimeline(d);
  const renewals = (db.prepare(`SELECT id, extra_days, price_cents, currency, status, paid_at, created_at, url_token FROM renewals WHERE deal_id = ? ORDER BY created_at DESC`).all(d.id) as { id: string; extra_days: number; price_cents: number; currency: string; status: string; paid_at: string | null; created_at: string; url_token: string | null }[])
    .map(({ url_token, ...r }) => ({ ...r, renewal_url: r.status === "open" && url_token ? `${config.appUrl}/r/${url_token}` : null }));
  return {
    id: d.id, title: d.title, usage_type: d.usage_type, platforms: JSON.parse(d.platforms) as string[],
    start_date: d.start_date, usage_days: d.usage_days, fee_cents: d.fee_cents, renewal_cents: d.renewal_cents,
    currency: d.currency, remind_days: d.remind_days, notes: d.notes, status: d.status,
    sent_at: d.sent_at, opened_at: d.opened_at, signed_at: d.signed_at, signer_name: d.signer_name, signed_hash: d.signed_hash,
    created_at: d.created_at, updated_at: d.updated_at, sample: !!d.sample, cover: d.cover ?? null,
    ...feeState(d),
    ...timeline,
    brand, brand_pages: brandPageLinks(brand), renewals,
    links: links.map((l) => ({ ...l, after_end: timeline.phase === "ended" && l.state === "live" && l.kind !== "creator_post" })),
  };
}

export function feeState(d: DealRow) {
  const due = d.signed_at && d.pay_within_days != null ? addDays(d.signed_at.slice(0, 10), d.pay_within_days) : null;
  const owed = d.status === "signed" && d.fee_cents > 0 && !d.fee_paid_at;
  return {
    pay_method: d.pay_method, pay_details: d.pay_details, pay_within_days: d.pay_within_days,
    fee_due_date: due, fee_paid_at: d.fee_paid_at, fee_paid_via: d.fee_paid_via,
    fee_late: owed && !!due && due < userToday(d.user_id),
    pay_url: owed && d.pay_method === "card" && d.pay_token ? `${config.appUrl}/p/${d.pay_token}` : null,
  };
}

const addDays = (day: string, n: number) => iso(new Date(Date.parse(day + "T00:00:00Z") + n * DAY));

export function getDeal(user: User, dealId: string) {
  return serializeDeal(getDealRow(user, dealId));
}

export function listDeals(user: User) {
  const rows = db.prepare(`SELECT d.*, b.name brand_name FROM deals d JOIN brands b ON b.id = d.brand_id WHERE d.user_id = ? ORDER BY d.created_at DESC`).all(user.id) as DealRow[];
  const deals = rows.map(serializeDeal);
  const order = { ending: 0, ended: 1, active: 2, not_started: 3, draft: 4, cancelled: 5 } as const;
  return deals.sort((a, b) => order[a.phase] - order[b.phase] || a.days_left - b.days_left);
}

export function updateDeal(user: User, dealId: string, raw: unknown) {
  const d = getDealRow(user, dealId);
  const patch = DealPatch.parse(raw);
  const keys = Object.keys(patch);
  if (d.status === "cancelled") throw new BadRequest("This deal is cancelled.");
  if (d.status === "signed" && keys.some((k) => k !== "notes" && k !== "remind_days")) throw new BadRequest("Signed terms can't change. Send a renewal instead.");
  if (patch.brand_id) brandOwned(user.id, patch.brand_id);
  const pick = <K extends keyof typeof patch & keyof DealRow>(k: K) => (patch[k] !== undefined ? patch[k] : d[k]);
  remindFits(pick("remind_days") as number, pick("usage_days") as number);
  if ((patch.fee_cents ?? d.fee_cents) === 0) Object.assign(patch, { pay_method: null, pay_details: null, pay_within_days: null });
  else if (needsDetails(pick("pay_method") as string | null, pick("pay_details") as string | null)) throw new BadRequest("Add how the brand should pay you, for example your bank details.");
  const fields = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (!fields.length) return serializeDeal(d);
  const sets = fields.map(([k]) => `${k} = ?`).join(", ");
  const vals = fields.map(([k, v]) => (k === "platforms" ? JSON.stringify(v) : (v as unknown)));
  const reset = d.status === "sent" && keys.some((k) => k !== "remind_days") ? ", status = 'draft', sign_token_hash = NULL, sent_at = NULL, opened_at = NULL" : "";
  db.prepare(`UPDATE deals SET ${sets}${reset}, updated_at = ? WHERE id = ?`).run(...(vals as never[]), now(), d.id);
  logEvent("deal.updated", { dealId: d.id, userId: user.id, data: Object.keys(patch) });
  return getDeal(user, d.id);
}

export function cancelDeal(user: User, dealId: string) {
  const d = getDealRow(user, dealId);
  db.prepare(`UPDATE deals SET status = 'cancelled', updated_at = ? WHERE id = ?`).run(now(), d.id);
  logEvent("deal.cancelled", { dealId: d.id, userId: user.id });
  return d;
}

export function deleteDeal(user: User, dealId: string) {
  const d = getDealRow(user, dealId);
  db.prepare(`DELETE FROM deals WHERE id = ?`).run(d.id);
}

export function sendDeal(user: User, dealId: string) {
  const d = getDealRow(user, dealId);
  if (d.status === "signed") throw new BadRequest("This deal is already signed.");
  if (d.status === "cancelled") throw new BadRequest("This deal is cancelled.");
  if (d.sample) checkLimit(user);
  const t = token();
  db.prepare(`UPDATE deals SET status = 'sent', sample = 0, sign_token_hash = ?, sent_at = ?, opened_at = NULL, updated_at = ? WHERE id = ?`).run(sha256(t), now(), now(), d.id);
  logEvent("deal.sent", { dealId: d.id, userId: user.id });
  return { sign_url: `${config.appUrl}/s/${t}` };
}

export function termsSnapshot(d: DealRow, brandName: string, creatorName: string | null) {
  return {
    creator: creatorName, brand: brandName, title: d.title, usage_type: d.usage_type,
    platforms: JSON.parse(d.platforms) as string[], start_date: d.start_date, usage_days: d.usage_days,
    fee_cents: d.fee_cents, renewal_cents: d.renewal_cents, currency: d.currency, notes: d.notes,
    payment: d.fee_cents > 0 && d.pay_method ? { method: d.pay_method, details: d.pay_details, within_days: d.pay_within_days } : null,
  };
}

export type Terms = ReturnType<typeof termsSnapshot>;

export function markOpened(dealId: string, viewerId?: string | null) {
  const r = db.prepare(`UPDATE deals SET opened_at = ? WHERE id = ? AND status = 'sent' AND opened_at IS NULL AND user_id IS NOT ?`).run(now(), dealId, viewerId ?? null);
  if (r.changes) logEvent("deal.opened", { dealId });
}

export function dealBySignToken(t: string) {
  const d = db.prepare(`SELECT d.*, b.name brand_name FROM deals d JOIN brands b ON b.id = d.brand_id WHERE d.sign_token_hash = ?`).get(sha256(t)) as DealRow | undefined;
  if (!d) throw new NotFound("This link is not valid any more.");
  const creator = db.prepare(`SELECT name, email FROM users WHERE id = ?`).get(d.user_id) as { name: string | null; email: string | null };
  const terms = d.signed_snapshot ? (JSON.parse(d.signed_snapshot).terms as Terms) : termsSnapshot(d, d.brand_name!, creator.name);
  return { deal: d, creatorName: creator.name, terms, timeline: dealTimeline(d) };
}

const SignInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(200),
  agree: z.literal(true),
});

export async function signDeal(t: string, raw: unknown, meta: { ip?: string | null; userAgent?: string | null }) {
  const input = SignInput.parse(raw);
  const { deal, terms } = dealBySignToken(t);
  if (deal.status === "signed") return { already: true, signed_hash: deal.signed_hash, pay_url: feeState(deal).pay_url };
  if (deal.status !== "sent") throw new BadRequest("This deal can't be signed right now.");
  const snapshot = JSON.stringify({ terms, signer: { name: input.name, email: input.email }, signed_at: now(), ip: meta.ip ?? null, user_agent: meta.userAgent ?? null });
  const hash = sha256(snapshot);
  const payToken = deal.pay_method === "card" && deal.fee_cents > 0 ? token() : null;
  db.prepare(
    `UPDATE deals SET status = 'signed', signed_at = ?, signer_name = ?, signer_email = ?, signed_snapshot = ?, signed_hash = ?, pay_token = ?, updated_at = ? WHERE id = ?`
  ).run(now(), input.name, input.email, snapshot, hash, payToken, now(), deal.id);
  logEvent("deal.signed", { dealId: deal.id, data: { signer: input.name } });
  const owner = db.prepare(`SELECT email FROM users WHERE id = ?`).get(deal.user_id) as { email: string | null };
  const payUrl = payToken ? `${config.appUrl}/p/${payToken}` : null;
  const payLine = payUrl ? `\n\nPay the fee by card:\n${payUrl}` : "";
  const mails = [{ to: input.email, subject: `Signed: ${deal.title}`, text: `You signed "${deal.title}" for ${deal.brand_name}. Your copy of the terms:\n${config.appUrl}/s/${t}${payLine}\n\nProof code: ${hash}` }];
  if (owner.email) mails.push({ to: owner.email, subject: `${deal.brand_name} signed "${deal.title}"`, text: `${input.name} signed the terms for ${deal.brand_name}.\n\n${config.appUrl}/app/deals/${deal.id}` });
  await Promise.all(mails.map((m) => sendMail(m).catch((e) => console.error("[mail]", e))));
  return { already: false, signed_hash: hash, pay_url: payUrl };
}
