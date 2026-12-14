import { db } from "./db";
import { id, sha256, token } from "./ids";
import { termsSnapshot, type DealRow } from "./deals";
import type { User } from "./session";

const DAY = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const stamp = (offset: number, hour = 11) => `${day(offset)} ${String(hour).padStart(2, "0")}:00:00`;

type Sample = {
  brand: string; title: string; cover: string; usage: string; platforms: string[]; start: number; days: number; fee: number; renewal: number;
  status: "signed" | "sent"; signer?: string; opened?: number;
  link?: { kind: string; url: string; state: string };
  renewals?: { created: number; extra: number; price: number; status: "open" | "paid"; paid?: number }[];
  pay: { method: "card" | "transfer" | "grade" | "other"; within: number; details?: string; paid?: number };
};

const BANK = "Bank transfer to the account on my invoice.";

const SAMPLES: Sample[] = [
  { brand: "Glow Labs", title: "Morning routine video", cover: "serum.webp?v=2", usage: "paid_ads", platforms: ["instagram"], start: -24, days: 30, fee: 50000, renewal: 15000, status: "signed", signer: "Maya Chen",
    pay: { method: "grade", within: 14, details: "Grade, to the email on my invoice.", paid: -15 } },
  { brand: "Nomad Coffee", title: "Iced latte at home", cover: "latte.webp", usage: "whitelisting", platforms: ["instagram", "tiktok"], start: -34, days: 30, fee: 80000, renewal: 24000, status: "signed", signer: "Leo Park",
    link: { kind: "brand_post", url: "https://www.instagram.com/p/sample-nomad", state: "live" }, pay: { method: "card", within: 0, paid: -35 } },
  { brand: "Field Beauty", title: "Lip tint try-on", cover: "lipstick.webp", usage: "paid_ads", platforms: ["tiktok"], start: 5, days: 30, fee: 45000, renewal: 12000, status: "sent", opened: -1,
    pay: { method: "transfer", within: 30, details: BANK } },
  { brand: "Kite Audio", title: "Headphones try-on", cover: "headphones.webp", usage: "organic", platforms: ["youtube"], start: -50, days: 60, fee: 90000, renewal: 30000, status: "signed", signer: "Sam Ortiz",
    renewals: [{ created: -15, extra: 60, price: 30000, status: "paid", paid: -12 }], pay: { method: "card", within: 7, paid: -50 } },
  { brand: "Lumen Candles", title: "Evening wind-down", cover: "candle.webp", usage: "spark", platforms: ["tiktok"], start: -20, days: 90, fee: 35000, renewal: 10000, status: "signed", signer: "Ines Rocha",
    pay: { method: "transfer", within: 14, details: BANK } },
  { brand: "Glow Labs", title: "Night serum launch", cover: "bottle.webp", usage: "organic", platforms: ["instagram", "tiktok"], start: -110, days: 30, fee: 40000, renewal: 12000, status: "signed", signer: "Maya Chen",
    pay: { method: "card", within: 7, paid: -112 } },
  { brand: "Glow Labs", title: "Sunscreen on the go", cover: "sunglasses.webp", usage: "paid_ads", platforms: ["instagram"], start: 12, days: 45, fee: 65000, renewal: 18000, status: "sent", opened: -2,
    pay: { method: "grade", within: 14, details: "Grade, to the email on my invoice." } },
  { brand: "Nomad Coffee", title: "Breakfast with Nomad", cover: "granola.webp", usage: "organic", platforms: ["tiktok"], start: -6, days: 60, fee: 55000, renewal: 15000, status: "signed", signer: "Leo Park",
    pay: { method: "card", within: 7, paid: -8 } },
  { brand: "Pine Studio", title: "Plant care routine", cover: "plant.webp", usage: "paid_ads", platforms: ["instagram"], start: -55, days: 30, fee: 60000, renewal: 20000, status: "signed", signer: "Noor Ali",
    renewals: [{ created: -24, extra: 30, price: 20000, status: "open" }], pay: { method: "other", within: 30, details: "PayPal to the email on my invoice.", paid: -40 } },
];

const event = db.prepare(`INSERT INTO events (deal_id, user_id, type, data, created_at) VALUES (?, ?, ?, ?, ?)`);

function hasSampleDeals(userId: string) {
  return !!db.prepare(`SELECT 1 FROM deals WHERE user_id = ? AND sample = 1 LIMIT 1`).get(userId);
}

export function addSampleDeals(user: User) {
  if (hasSampleDeals(user.id)) return { added: 0 };
  db.transaction(() => {
    const brands = new Map<string, string>();
    for (const s of SAMPLES) {
      let brandId = brands.get(s.brand);
      if (!brandId) {
        brandId = id("brand");
        brands.set(s.brand, brandId);
        db.prepare(`INSERT INTO brands (id, user_id, name, contact_email) VALUES (?,?,?,?)`).run(brandId, user.id, s.brand, `hello@${s.brand.toLowerCase().replace(/\W/g, "")}.example`);
      }
      const dealId = id("deal");
      const created = stamp(s.start - 6, 10);
      const sent = stamp(s.start - 4);
      db.prepare(
        `INSERT INTO deals (id, user_id, brand_id, title, usage_type, platforms, start_date, usage_days, fee_cents, renewal_cents, status, sign_token_hash, sent_at, opened_at,
           pay_method, pay_details, pay_within_days, sample, cover, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)`
      ).run(dealId, user.id, brandId, s.title, s.usage, JSON.stringify(s.platforms), day(s.start), s.days, s.fee, s.renewal, s.status, sha256(token()), sent,
        s.status === "sent" && s.opened != null ? stamp(s.opened, 16) : stamp(s.start - 3, 9), s.pay.method, s.pay.details ?? null, s.pay.within, `/img/${s.cover}`, created, created);
      event.run(dealId, user.id, "deal.created", null, created);
      event.run(dealId, user.id, "deal.sent", null, sent);
      event.run(dealId, null, "deal.opened", null, s.status === "sent" && s.opened != null ? stamp(s.opened, 16) : stamp(s.start - 3, 9));

      if (s.status === "signed") {
        const row = db.prepare(`SELECT * FROM deals WHERE id = ?`).get(dealId) as DealRow;
        const signedAt = stamp(s.start - 2, 15);
        const email = `${s.signer!.split(" ")[0].toLowerCase()}@${s.brand.toLowerCase().replace(/\W/g, "")}.example`;
        const snapshot = JSON.stringify({ terms: termsSnapshot(row, s.brand, user.name), signer: { name: s.signer, email }, signed_at: signedAt, ip: null, user_agent: null });
        db.prepare(`UPDATE deals SET signed_at = ?, signer_name = ?, signer_email = ?, signed_snapshot = ?, signed_hash = ? WHERE id = ?`)
          .run(signedAt, s.signer, email, snapshot, sha256(snapshot), dealId);
        event.run(dealId, null, "deal.signed", JSON.stringify({ signer: s.signer }), signedAt);
        if (s.pay.method === "card") db.prepare(`UPDATE deals SET pay_token = ? WHERE id = ?`).run(token(), dealId);
        if (s.pay.paid != null) {
          const via = s.pay.method === "card" ? "card" : "marked";
          db.prepare(`UPDATE deals SET fee_paid_at = ?, fee_paid_via = ?, fee_payer_email = ? WHERE id = ?`)
            .run(stamp(s.pay.paid, 13), via, via === "card" ? email : null, dealId);
          event.run(dealId, via === "card" ? null : user.id, "fee.paid", JSON.stringify({ via }), stamp(s.pay.paid, 13));
        }
      }
      if (s.link) {
        db.prepare(`INSERT INTO deal_links (id, deal_id, url, kind, state, last_checked_at, went_live_at, alerted_at) VALUES (?,?,?,?,?,?,?,?)`)
          .run(id("link"), dealId, s.link.url, s.link.kind, s.link.state, stamp(0, 8), stamp(s.start, 12), stamp(s.start + s.days, 9));
        event.run(dealId, user.id, "link.added", null, stamp(s.start, 12));
        event.run(dealId, null, "link.after_end", null, stamp(s.start + s.days, 9));
      }
      for (const r of s.renewals || []) {
        const t = token();
        db.prepare(`INSERT INTO renewals (id, deal_id, token_hash, url_token, extra_days, price_cents, status, paid_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
          .run(id("ren"), dealId, sha256(t), r.status === "open" ? t : null, r.extra, r.price, r.status, r.paid != null ? stamp(r.paid, 14) : null, stamp(r.created));
        event.run(dealId, user.id, "renewal.created", JSON.stringify({ extra_days: r.extra, price_cents: r.price }), stamp(r.created));
        if (r.paid != null) event.run(dealId, null, "renewal.paid", JSON.stringify({ extra_days: r.extra, price_cents: r.price }), stamp(r.paid, 14));
      }
    }
  })();
  return { added: SAMPLES.length };
}

export function removeSampleDeals(user: User) {
  dropSampleDeals(user.id);
  return { removed: true };
}

export function dropSampleDeals(userId: string) {
  db.transaction(() => {
    const brands = db.prepare(`SELECT DISTINCT brand_id FROM deals WHERE user_id = ? AND sample = 1`).all(userId) as { brand_id: string }[];
    db.prepare(`DELETE FROM deals WHERE user_id = ? AND sample = 1`).run(userId);
    const drop = db.prepare(`DELETE FROM brands WHERE id = ? AND NOT EXISTS (SELECT 1 FROM deals WHERE brand_id = ?)`);
    for (const b of brands) drop.run(b.brand_id, b.brand_id);
  })();
}
