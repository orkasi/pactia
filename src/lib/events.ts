import { db } from "./db";

type EventType =
  | "deal.created" | "deal.updated" | "deal.sent" | "deal.opened" | "deal.signed" | "deal.cancelled"
  | "link.added" | "link.removed" | "link.live" | "link.down" | "link.after_end"
  | "renewal.created" | "renewal.paid" | "renewal.declined" | "renewal.cancelled"
  | "renewal.paid_closed" | "fee.paid" | "fee.paid_twice" | "fee.unmarked" | "reminder.sent" | "brand.emailed";

export function logEvent(type: EventType, opts: { dealId?: string | null; userId?: string | null; data?: unknown } = {}) {
  db.prepare(`INSERT INTO events (deal_id, user_id, type, data) VALUES (?, ?, ?, ?)`).run(
    opts.dealId ?? null,
    opts.userId ?? null,
    type,
    opts.data === undefined ? null : JSON.stringify(opts.data)
  );
}

export function dealEvents(dealId: string) {
  return (db.prepare(`SELECT type, data, created_at FROM events WHERE deal_id = ? ORDER BY id DESC LIMIT 100`).all(dealId) as {
    type: string; data: string | null; created_at: string;
  }[]).map((e) => ({ ...e, data: e.data ? JSON.parse(e.data) : null }));
}
