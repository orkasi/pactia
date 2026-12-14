import type { Deal } from "@/lib/deals";

type Entry = { month: string; currency: string; fee: number; renewal: number };

const feeDate = (d: Deal): string | null => d.fee_paid_at ?? (d.status === "signed" && !d.pay_method ? d.signed_at : null);

export const paidItems = (d: Deal) => [
  ...(feeDate(d) && d.fee_cents ? [{ price_cents: d.fee_cents, currency: d.currency }] : []),
  ...d.renewals.filter((r) => r.status === "paid").map((r) => ({ price_cents: r.price_cents, currency: r.currency })),
];

export const unpaid = (deals: Deal[]) =>
  deals.filter((d) => d.status === "signed" && d.fee_cents > 0 && d.pay_method && !d.fee_paid_at);

export function byMonth(deals: Deal[]): Entry[] {
  const map = new Map<string, Entry>();
  const add = (date: string | null, currency: string, key: "fee" | "renewal", cents: number) => {
    if (!date || !cents) return;
    const month = date.slice(0, 7);
    const e = map.get(month + currency) || { month, currency, fee: 0, renewal: 0 };
    e[key] += cents;
    map.set(month + currency, e);
  };
  for (const d of deals) {
    add(feeDate(d), d.currency, "fee", d.fee_cents);
    for (const r of d.renewals) if (r.status === "paid") add(r.paid_at, r.currency, "renewal", r.price_cents);
  }
  return [...map.values()].sort((a, b) => b.month.localeCompare(a.month));
}
