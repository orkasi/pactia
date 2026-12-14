"use client";

import type { Brand, Deal, Terms } from "@/lib/deals";

export type { Brand, Deal, Terms };

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  document.cookie = `tz=${Intl.DateTimeFormat().resolvedOptions().timeZone}; path=/; max-age=31536000; samesite=lax`;
  const res = await fetch(path, {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "content-type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { status: res.status, data });
  return data as T;
}

export function errorText(e: unknown, withField = false) {
  const { message, data } = e as { message?: string; data?: { issues?: { path?: string; message: string }[] } };
  return data?.issues?.map((i) => withField && i.path ? `${i.path}: ${i.message}` : i.message).join(", ") || message || "Something went wrong";
}

export function toCents(s: string): number | undefined {
  let t = s.replace(/[\s$€£₺]/g, "");
  if (!t) return undefined;
  if (!/^\d[\d.,]*$/.test(t)) return NaN;
  t = /^\d+,\d{1,2}$/.test(t) ? t.replace(",", ".") : t.replace(/,/g, "");
  const n = Math.round(Number(t) * 100);
  return Number.isFinite(n) ? n : NaN;
}

export const MAX_CENTS = 99_999_999;

export function amountError(what: string, c: number | undefined, min = 0) {
  if (c === undefined) return null;
  if (Number.isNaN(c)) return `${what} must be a number, like 400 or 49.99.`;
  if (c < min) return min ? `${what} must be at least ${min / 100}, or leave it empty.` : `${what} can't be below 0.`;
  return c > MAX_CENTS ? `${what} can be at most 999,999.99.` : null;
}

export const money = (cents: number | null | undefined, cur = "usd") =>
  cents == null ? "" : new Intl.NumberFormat("en-US", { style: "currency", currency: cur.toUpperCase(), maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export function totals(items: { price_cents: number; currency: string }[]) {
  const by = new Map<string, number>();
  for (const it of items) by.set(it.currency, (by.get(it.currency) || 0) + it.price_cents);
  return [...by].filter(([, c]) => c > 0).map(([cur, c]) => money(c, cur)).join(" · ");
}

export const STAGES = [
  { bg: "#e9d6c8", ink: "#fbfaf6", d: "M24 10h12v8l6 8v44a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V26l6-8z" },
  { bg: "#7b5cff", ink: "#e9d6c8", d: "M12 22h36v6H12zM14 28h32l-4 42a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z" },
  { bg: "#e7e2d6", ink: "#1d1530", d: "M20 8h20v6l-2 58a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3L20 14z" },
  { bg: "#1d1530", ink: "#e7e2d6", d: "M18 12h24l2 6v50l-2 6H18l-2-6V18z" },
];

export const fullDate = (iso: string) => new Date(iso.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const shortDate = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const fromDb = (ts: string) => new Date(ts.replace(" ", "T") + "Z");
export const localDay = (ts: string) => fromDb(ts).toLocaleDateString("en-CA");
export const localTime = (ts: string) => fromDb(ts).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const today = () => new Date().toLocaleDateString("en-CA");

export const USAGE_LABEL: Record<string, string> = { organic: "Organic posts", paid_ads: "Paid ads", whitelisting: "Whitelisting", spark: "Spark Ads" };

export function phasePill(phase: string, daysLeft: number) {
  switch (phase) {
    case "ending": return { cls: "pill warn", text: `${daysLeft} day${daysLeft === 1 ? "" : "s"} left` };
    case "ended": return { cls: "pill bad", text: daysLeft === 0 ? "Ended today" : `Ended ${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago` };
    case "active": return { cls: "pill ok", text: `${daysLeft} days left` };
    case "not_started": return { cls: "pill", text: "Starts soon" };
    case "cancelled": return { cls: "pill", text: "Cancelled" };
    default: return { cls: "pill", text: "Not signed yet" };
  }
}

export const PLATFORM_LABEL: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook" };
export const platformList = (p: string[]) => p.map((x) => PLATFORM_LABEL[x] ?? x).join(", ") || "Any";

export const CURRENCIES = ["usd", "eur", "gbp", "cad", "aud", "try", "chf", "sek", "nok", "dkk", "pln", "nzd"];

export const PAY_LABEL: Record<string, string> = { card: "By card through Pactia", transfer: "By bank transfer", other: "Another way" };

export function payTerms(p: { method: string; within_days: number | null } | null) {
  if (!p) return "";
  const when = p.within_days == null ? "" : p.within_days === 0 ? ", when the brand signs" : `, within ${p.within_days} days of signing`;
  return PAY_LABEL[p.method] + when;
}

type MailKind = "sign" | "renewal" | "fee";
export function brandMail(kind: MailKind, d: Deal, url: string | null, extra: { days?: number; price?: string } = {}) {
  const to = d.brand?.contact_email;
  if (!to) return null;
  const fee = money(d.fee_cents, d.currency);
  const [subject, lines] = {
    sign: [`Terms for ${d.title}`, [`Here are the terms for ${d.title}. You can read and sign them here, no account needed:`, url]],
    renewal: [`More time for ${d.title}`, [`The usage rights for ${d.title} end on ${fullDate(d.end_date)}. If you'd like to keep running it, you can add ${extra.days} more days for ${extra.price} here:`, url]],
    fee: [`${fee} fee for ${d.title}`, url ? [`A quick reminder about the ${fee} fee for ${d.title}. You can pay it here:`, url] : [`A quick reminder about the ${fee} fee for ${d.title}. The payment details are in the signed terms.`]],
  }[kind] as [string, (string | null)[]];
  const body = ["Hi,", lines.filter(Boolean).join("\n"), "Thanks"].join("\n\n");
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
