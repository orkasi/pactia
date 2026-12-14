"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { type Brand as BrandT, type Deal, api, errorText, phasePill, shortDate, totals, USAGE_LABEL } from "@/components/client";
import DealCell from "@/components/DealCell";
import { paidItems } from "@/components/income";
import Skeleton from "@/components/Skeleton";

const FIELDS = [
  { k: "name", label: "Name", required: true },
  { k: "contact_email", label: "Contact email", type: "email" },
  { k: "instagram", label: "Instagram", placeholder: "@brand" },
  { k: "tiktok", label: "TikTok", placeholder: "@brand" },
  { k: "website", label: "Website", type: "url", placeholder: "https://" },
] as const;

export default function Brand({ id }: { id: string }) {
  const router = useRouter();
  const [b, setB] = useState<BrandT | false | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [f, setF] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [br, d] = await Promise.all([api<{ brands: BrandT[] }>("/api/brands"), api<{ deals: Deal[] }>("/api/deals")]);
    const brand = br.brands.find((x) => x.id === id);
    setB(brand ?? false);
    if (brand) document.title = `${brand.name} · Pactia`;
    if (brand) setF(Object.fromEntries(FIELDS.map(({ k }) => [k, brand[k] ? (k === "instagram" || k === "tiktok" ? "@" + brand[k] : brand[k]) : ""])));
    setDeals(d.deals.filter((x) => x.brand.id === id));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (b === false) return <div className="card"><h2>Brand not found</h2><Link href="/app/brands">All brands</Link></div>;
  if (!b) return <Skeleton rows={4} />;
  const kept = deals.filter((d) => d.phase !== "cancelled");
  const earned = totals(kept.flatMap(paidItems));
  const waiting = totals(kept.filter((d) => d.status === "signed" && d.fee_cents > 0 && !d.fee_paid_at && d.pay_method).map((d) => ({ price_cents: d.fee_cents, currency: d.currency })));

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      await api(`/api/brands/${id}`, { method: "PATCH", body: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || (k === "name" ? v : null)])) });
      await load(); setMsg({ ok: true, text: "Saved" });
    } catch (err) { setMsg({ ok: false, text: errorText(err, true) }); }
    setBusy(false);
  }

  async function remove() {
    if (!b || !confirm(`Delete ${b.name}?`)) return;
    try { await api(`/api/brands/${id}`, { method: "DELETE" }); router.push("/app/brands"); } catch (err) { setMsg({ ok: false, text: errorText(err) }); }
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head">
        <div><Link href="/app/brands" className="eyebrow" style={{ textDecoration: "none" }}>← All brands</Link><h1>{b.name}</h1></div>
        <Link className="btn" href={`/app/deals/new?brand=${id}`}>+ New deal</Link>
      </div>

      <section className="stats" aria-label="Totals">
        <div className="stat"><span>Deals</span><b>{kept.length}</b></div>
        <div className="stat"><span>Paid you</span><b>{earned || "Nothing yet"}</b></div>
        <div className="stat"><span>Waiting to be paid</span><b>{waiting || "Nothing"}</b></div>
      </section>

      <div className="card grid">
        <h2>Deals</h2>
        {deals.length === 0 ? <p className="muted" style={{ margin: 0 }}>No deals with {b.name} yet.</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="t sm-hide-2">
              <thead><tr><th scope="col" style={{ width: "40%" }}>Video</th><th scope="col">Rights</th><th scope="col">Ends</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {deals.map((d, i) => {
                  const p = phasePill(d.phase, d.days_left);
                  return (
                    <tr key={d.id} className="row-link" onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) router.push(`/app/deals/${d.id}`); }}>
                      <th scope="row"><DealCell d={d} i={i} /></th>
                      <td>{USAGE_LABEL[d.usage_type]}</td>
                      <td className="mono">{shortDate(d.end_date)}</td>
                      <td><span className={p.cls}>{p.text}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className="card form" style={{ maxWidth: "none" }} onSubmit={save}>
        <h2 className="full" style={{ margin: 0 }}>Details</h2>
        {FIELDS.map((x) => (
          <label key={x.k}>{x.label}<input type={"type" in x ? x.type : "text"} required={"required" in x} placeholder={"placeholder" in x ? x.placeholder : undefined} value={f[x.k] ?? ""} onChange={(e) => setF({ ...f, [x.k]: e.target.value })} /></label>
        ))}
        <div className="full row">
          <button className="btn" disabled={busy}>Save</button>
          {msg && <span className={msg.ok ? "muted" : "err"}>{msg.text}</span>}
          {deals.length === 0 && <button type="button" className="btn ghost" style={{ marginLeft: "auto" }} onClick={remove}>Delete brand</button>}
        </div>
      </form>

      <div className="card grid">
        <h2>Find your videos</h2>
        <p className="muted" style={{ margin: 0 }}>Look for your content on {b.name}&apos;s pages and in the ad libraries.</p>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>{b.pages.map((p) => <a key={p.url} className="btn ghost sm" href={p.url} target="_blank" rel="noreferrer">{p.label} ↗</a>)}</div>
      </div>
    </div>
  );
}
