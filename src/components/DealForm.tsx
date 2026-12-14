"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Brand, type Deal, api, CURRENCIES, errorText, PLATFORM_LABEL, toCents, today } from "@/components/client";

const PLATFORMS = Object.keys(PLATFORM_LABEL);
const cents = (c: number | null | undefined) => (c == null ? "" : String(c / 100));
const fields = (deal?: Deal) => ({
  brand_id: deal?.brand.id ?? "", brand_name: "", instagram: "", tiktok: "", contact_email: "",
  title: deal?.title ?? "", usage_type: deal?.usage_type ?? "paid_ads", platforms: deal?.platforms ?? ["instagram"],
  start_date: deal?.start_date ?? new Date().toISOString().slice(0, 10), usage_days: String(deal?.usage_days ?? 30),
  fee: cents(deal?.fee_cents || null), renewal: cents(deal?.renewal_cents), currency: deal?.currency ?? "usd", remind_days: String(deal?.remind_days ?? 7),
  pay_method: deal?.pay_method ?? "card", pay_details: deal?.pay_details ?? "", pay_within_days: String(deal?.pay_within_days ?? 30), notes: deal?.notes ?? "",
});
type Fields = ReturnType<typeof fields>;

export default function DealForm({ deal }: { deal?: Deal }) {
  const router = useRouter();
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState(() => fields(deal));
  const [err, setErr] = useState<string | null>(null);
  const [limit, setLimit] = useState(false);
  const [busy, setBusy] = useState(false);
  const cur = f.currency.toUpperCase();

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => {
    if (!deal) {
      const q = new URLSearchParams(location.search), from = q.get("from"), pre = q.get("brand");
      set("start_date", today());
      if (pre) set("brand_id", pre);
      if (from) api<Deal>(`/api/deals/${from}`).then((src) => setF({ ...fields(src), start_date: today() })).catch(() => {});
    }
    api<{ brands: Brand[] }>("/api/brands").then((r) => setBrands(r.brands));
  }, [deal]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true);
    const fee = toCents(f.fee) ?? 0;
    const terms = {
      title: f.title, usage_type: f.usage_type, platforms: f.platforms, start_date: f.start_date, currency: f.currency,
      usage_days: Number(f.usage_days), fee_cents: fee, renewal_cents: toCents(f.renewal) ?? null, remind_days: Number(f.remind_days), notes: f.notes.trim() || null,
      ...(fee ? { pay_method: f.pay_method, pay_details: f.pay_method === "card" ? null : f.pay_details, pay_within_days: Number(f.pay_within_days) } : { pay_method: null, pay_details: null, pay_within_days: null }),
    };
    try {
      const saved = deal
        ? await api<{ id: string }>(`/api/deals/${deal.id}`, { method: "PATCH", body: { ...terms, brand_id: f.brand_id } })
        : await api<{ id: string }>("/api/deals", {
            body: { ...terms, ...(f.brand_id ? { brand_id: f.brand_id } : { brand: { name: f.brand_name, instagram: f.instagram || null, tiktok: f.tiktok || null, contact_email: f.contact_email || null } }) },
          });
      router.push(`/app/deals/${saved.id}`);
    } catch (e) {
      setErr(errorText(e, true));
      setLimit((e as { status?: number }).status === 402);
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      {deal?.status === "sent" && <div className="note full">Saving makes a new signing link. The old one stops working.</div>}
      <label className="full">Brand
        <select value={f.brand_id} onChange={(e) => set("brand_id", e.target.value)}>
          {!deal && <option value="">New brand</option>}
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      {!f.brand_id && <>
        <label>Brand name<input required value={f.brand_name} onChange={(e) => set("brand_name", e.target.value)} placeholder="Glow Labs" /></label>
        <label>Brand contact email<input type="email" value={f.contact_email} onChange={(e) => set("contact_email", e.target.value)} placeholder="Optional" /></label>
        <label>Brand Instagram<input value={f.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="@glowlabs" /></label>
        <label>Brand TikTok<input value={f.tiktok} onChange={(e) => set("tiktok", e.target.value)} placeholder="@glowlabs" /></label>
      </>}
      <label className="full">What you made<input required value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="2 videos for the serum launch" /></label>
      <label>How the brand can use it
        <select value={f.usage_type} onChange={(e) => set("usage_type", e.target.value)}>
          <option value="organic">Organic posts</option><option value="paid_ads">Paid ads</option>
          <option value="whitelisting">Whitelisting</option><option value="spark">Spark Ads</option>
        </select>
      </label>
      <label>Platforms
        <div className="row" style={{ gap: 8 }}>
          {PLATFORMS.map((p) => (
            <button type="button" key={p} className={f.platforms.includes(p) ? "btn" : "btn ghost"} style={{ padding: "6px 12px", fontSize: 13 }}
              onClick={() => set("platforms", f.platforms.includes(p) ? f.platforms.filter((x) => x !== p) : [...f.platforms, p])}>{PLATFORM_LABEL[p]}</button>
          ))}
        </div>
      </label>
      <label>Usage starts<input type="date" required value={f.start_date} onChange={(e) => set("start_date", e.target.value)} /></label>
      <label>For how many days<input type="number" min={1} required value={f.usage_days} onChange={(e) => set("usage_days", e.target.value)} /></label>
      <label>Fee
        <div className="money">
          <input inputMode="decimal" value={f.fee} onChange={(e) => set("fee", e.target.value)} placeholder="400" />
          <select value={f.currency} onChange={(e) => set("currency", e.target.value)} aria-label="Currency">{CURRENCIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select>
        </div>
      </label>
      <label>Price for 30 more days ({cur})<input inputMode="decimal" value={f.renewal} onChange={(e) => set("renewal", e.target.value)} placeholder="150" /></label>
      {!!toCents(f.fee) && <>
        <label>How the brand pays you
          <select value={f.pay_method} onChange={(e) => set("pay_method", e.target.value)}>
            <option value="card">By card through Pactia</option><option value="transfer">By bank transfer</option><option value="other">Another way</option>
          </select>
        </label>
        <label>Pay within (days after signing)<input type="number" min={0} max={180} required value={f.pay_within_days} onChange={(e) => set("pay_within_days", e.target.value)} /></label>
        {f.pay_method !== "card" && (
          <label className="full">{f.pay_method === "transfer" ? "Your bank details" : "How to pay you"}
            <textarea required rows={3} maxLength={500} value={f.pay_details} onChange={(e) => set("pay_details", e.target.value)}
              placeholder={f.pay_method === "transfer" ? "Account holder, bank, IBAN" : "PayPal email, Wise, invoice…"} />
          </label>
        )}
      </>}
      <label>Remind me this many days before the end<input type="number" min={0} max={90} value={f.remind_days} onChange={(e) => set("remind_days", e.target.value)} /></label>
      <label className="full">Anything else the brand agrees to<textarea rows={2} maxLength={2000} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Optional. For example: no edits to the voiceover, credit @you in the caption." /></label>
      {err && <div className="err full">{err} {limit && <Link href="/app/billing">See Pro</Link>}</div>}
      <div className="full row"><button className="btn acc" disabled={busy}>{deal ? "Save changes" : "Save deal"}</button><Link className="btn ghost" href={deal ? `/app/deals/${deal.id}` : "/app"}>Cancel</Link></div>
    </form>
  );
}
