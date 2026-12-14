import { config } from "./config";
import { listDeals } from "./deals";
import type { User } from "./session";

type Deal = ReturnType<typeof listDeals>[number];

const USAGE: Record<string, string> = { organic: "Organic posts", paid_ads: "Paid ads", whitelisting: "Whitelisting", spark: "Spark Ads" };
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
const day = (iso: string) => iso.replace(/-/g, "");
const next = (iso: string) => new Date(Date.parse(iso + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);
const esc = (s: string) => s.replace(/[\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
const fold = (line: string) => line.match(/.{1,73}/gu)!.join("\r\n ");

function event(uid: string, date: string, summary: string, body: string, alarmDays?: number) {
  return [
    "BEGIN:VEVENT", `UID:${uid}@pactia`, `DTSTAMP:${stamp()}`, `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(next(date))}`,
    `SUMMARY:${esc(summary)}`, `DESCRIPTION:${esc(body)}`, "TRANSP:TRANSPARENT",
    ...(alarmDays ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(summary)}`, `TRIGGER:-P${alarmDays}D`, "END:VALARM"] : []),
    "END:VEVENT",
  ];
}

export function calendar(user: User) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pactia//Deals//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Pactia deals"];
  for (const d of listDeals(user)) {
    if (d.status !== "signed" || d.phase === "cancelled") continue;
    const url = `${config.appUrl}/app/deals/${d.id}`;
    lines.push(...event(`end-${d.id}`, d.end_date, `Rights end: ${d.brand.name}`, `${d.title}\n${url}`, d.remind_days || undefined));
    if (d.fee_due_date && !d.fee_paid_at && d.fee_cents > 0) lines.push(...event(`fee-${d.id}`, d.fee_due_date, `Fee due: ${d.brand.name}`, `${d.title}\n${url}`));
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const amount = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2));
const state = (d: Deal) => d.status === "cancelled" ? "Cancelled" : d.status !== "signed" ? (d.status === "sent" ? "Sent" : "Not sent") : d.phase === "ended" ? "Ended" : d.phase === "not_started" ? "Starts soon" : "Running";

export function csv(user: User) {
  const head = ["Brand", "Video", "Rights", "Platforms", "Starts", "Ends", "Status", "Currency", "Fee", "Fee paid on", "Renewals paid", "Renewal income", "Signed by"];
  const rows = listDeals(user).filter((d) => !d.sample).map((d) => {
    const paid = d.renewals.filter((r) => r.status === "paid");
    return [d.brand.name, d.title, USAGE[d.usage_type], d.platforms.join(" "), d.start_date, d.end_date, state(d), d.currency.toUpperCase(),
      amount(d.fee_cents), d.fee_paid_at?.slice(0, 10) ?? "", paid.length, amount(paid.reduce((n, r) => n + r.price_cents, 0)), d.signer_name ?? ""];
  });
  return "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
