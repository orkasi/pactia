"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Brand, type Deal, api, shortDate, STAGES, totals } from "@/components/client";
import { paidItems } from "@/components/income";
import Skeleton from "@/components/Skeleton";

export default function Brands() {
  const router = useRouter();
  const [data, setData] = useState<{ brands: Brand[]; deals: Deal[] } | null>(null);
  useEffect(() => { Promise.all([api<{ brands: Brand[] }>("/api/brands"), api<{ deals: Deal[] }>("/api/deals")]).then(([b, d]) => setData({ brands: b.brands, deals: d.deals })); }, []);
  if (!data) return <Skeleton title="Brands" rows={4} />;
  const rows = data.brands.map((b) => {
    const deals = data.deals.filter((d) => d.brand.id === b.id && d.phase !== "cancelled");
    const live = deals.filter((d) => ["active", "ending", "not_started"].includes(d.phase)).length;
    const last = deals.map((d) => d.end_date).sort().pop();
    return { ...b, deals: deals.length, live, last, earned: totals(deals.flatMap(paidItems)), cents: deals.flatMap(paidItems).reduce((n, i) => n + i.price_cents, 0) };
  }).sort((a, b) => b.cents - a.cents || b.deals - a.deals);

  return (
    <>
      <div className="page-head"><div><h1>Brands</h1><div className="muted">Everyone you've worked with, by what they've paid you.</div></div></div>
      {rows.length === 0 ? (
        <div className="card empty"><b>No brands yet.</b><span className="muted">Brands show up here when you add a deal.</span><div><Link className="btn" href="/app/deals/new">Add a deal</Link></div></div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="t sm-hide-24">
            <thead><tr><th scope="col" style={{ width: "34%" }}>Brand</th><th scope="col">Deals</th><th scope="col">Running</th><th scope="col">Latest end</th><th scope="col">Paid you</th></tr></thead>
            <tbody>
              {rows.map((b, i) => {
                const s = STAGES[i % STAGES.length];
                return (
                  <tr key={b.id} className="row-link" onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) router.push(`/app/brands/${b.id}`); }}>
                    <th scope="row">
                      <Link href={`/app/brands/${b.id}`} className="t-video">
                        <span aria-hidden="true" className="t-thumb" style={{ background: s.bg, color: s.ink, fontWeight: 700 }}>{b.name.trim()[0]?.toUpperCase()}</span>
                        <span className="t-name"><b>{b.name}</b><span>{[b.instagram && `@${b.instagram}`, b.contact_email].filter(Boolean).join(" · ") || "No contact yet"}</span></span>
                      </Link>
                    </th>
                    <td>{b.deals}</td>
                    <td>{b.live ? <span className="tag ok">{b.live} running</span> : <span className="muted">None</span>}</td>
                    <td className="mono">{b.last ? shortDate(b.last) : "—"}</td>
                    <td><b>{b.earned || "Nothing yet"}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
