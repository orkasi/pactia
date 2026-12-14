import { fullDate, money } from "./format";

export type MailKind = "sign" | "renewal" | "fee";
type MailDeal = { title: string; end_date: string; fee_cents: number; currency: string };

export function brandMessage(kind: MailKind, d: MailDeal, url: string | null, extra: { days?: number; price?: string } = {}) {
  const fee = money(d.fee_cents, d.currency);
  const [subject, lines] = {
    sign: [`Terms for ${d.title}`, [`Here are the terms for ${d.title}. You can read and sign them here, no account needed:`, url]],
    renewal: [`More time for ${d.title}`, [`The usage rights for ${d.title} end on ${fullDate(d.end_date)}. If you'd like to keep running it, you can add ${extra.days} more days for ${extra.price} here:`, url]],
    fee: [`${fee} fee for ${d.title}`, url ? [`A quick reminder about the ${fee} fee for ${d.title}. You can pay it here:`, url] : [`A quick reminder about the ${fee} fee for ${d.title}. The payment details are in the signed terms.`]],
  }[kind] as [string, (string | null)[]];
  return { subject, body: ["Hi,", lines.filter(Boolean).join("\n")].join("\n\n") };
}
