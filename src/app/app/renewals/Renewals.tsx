"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, brandMail, localDay, money, shortDate, totals } from "@/components/client";
import DealCell from "@/components/DealCell";
import Skeleton from "@/components/Skeleton";

const STATUS: Record<string, { cls: string; text: string }> = {
  paid: { cls: "tag ok", text: "Paid" },
  declined: { cls: "tag bad", text: "Declined" },
  cancelled: { cls: "tag", text: "Withdrawn" },
};
const ORDER: Record<string, number> = { paid: 0, declined: 1, cancelled: 2 };

function CopyButton({ url }: { url: string | null }) {
  const [done, setDone] = useState(false);
  if (!url) return <span className="muted">Make a new one from the deal</span>;
  return <button type="button" className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(url); setDone(true); }}>{done ? "Copied" : "Copy link"}</button>;
}

export default function Renewals() {
  const [deals, setDeals] = useState<any[] | null>(null);
  useEffect(() => { api<{ deals: any[] }>("/api/deals").then((r) => setDeals(r.deals)); }, []);
  if (!deals) return <Skeleton title="Renewals" />;

  const rows = deals.flatMap((d, i) => d.renewals.map((r: any) => ({ d, i, r })));
  const waiting = rows.filter((x) => x.r.status === "open").sort((a, b) => a.r.created_at.localeCompare(b.r.created_at));
  const ready = deals.map((d, i) => ({ d, i })).filter(({ d }) => d.status === "signed" && (d.phase === "ending" || (d.phase === "ended" && d.days_left > -31)) && !d.renewals.some((r: any) => r.status === "open"))
    .sort((a, b) => a.d.end_date.localeCompare(b.d.end_date));
  const done = rows.filter((x) => x.r.status !== "open")
    .sort((a, b) => ORDER[a.r.status] - ORDER[b.r.status] || (b.r.paid_at || b.r.created_at).localeCompare(a.r.paid_at || a.r.created_at));

  return (
    <>
      <div className="page-head"><h1>Renewals</h1></div>
      <section className="stats" aria-label="Totals">
        <div className="stat"><span>Paid to you</span><b>{totals(done.filter((x) => x.r.status === "paid").map((x) => x.r)) || money(0)}</b></div>
        <div className="stat"><span>Waiting on brands</span><b>{totals(waiting.map((x) => x.r)) || money(0)}</b></div>
      </section>
      {ready.length > 0 && (
        <section aria-labelledby="ready-h" className="grid">
          <h2 id="ready-h">Ready for an offer</h2>
          <div style={{ overflowX: "auto" }}>
            <table className="t sm-hide-2">
              <thead><tr><th scope="col" style={{ width: "36%" }}>Video</th><th scope="col">Ends</th><th scope="col">30 more days</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {ready.map(({ d, i }) => (
                  <tr key={d.id}>
                    <th scope="row"><DealCell d={d} i={i} /></th>
                    <td className="mono">{d.phase === "ended" ? `Ended ${shortDate(d.end_date)}` : shortDate(d.end_date)}</td>
                    <td>{money(d.renewal_cents, d.currency) || <span className="muted">Not set</span>}</td>
                    <td><Link className="btn sm" href={`/app/deals/${d.id}`}>Make offer</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {rows.length === 0 && ready.length === 0 ? (
        <div className="card empty"><b>No renewals yet.</b><span className="muted">When a license is about to end, send the brand an offer from the deal page.</span><Link href="/app" className="btn ghost" style={{ marginTop: 10 }}>See your deals</Link></div>
      ) : (
        <>
          {waiting.length > 0 && (
            <section aria-labelledby="waiting-h" className="grid">
              <h2 id="waiting-h">Waiting on the brand</h2>
              <div style={{ overflowX: "auto" }}>
                <table className="t sm-hide-24">
                  <thead><tr><th scope="col" style={{ width: "36%" }}>Video</th><th scope="col">Extra time</th><th scope="col">Price</th><th scope="col">Sent</th><th scope="col"><span className="sr-only">Link</span></th></tr></thead>
                  <tbody>
                    {waiting.map(({ d, i, r }) => { const mail = r.renewal_url && brandMail("renewal", d, r.renewal_url, { days: r.extra_days, price: money(r.price_cents, r.currency) }); return (
                      <tr key={r.id}>
                        <th scope="row"><DealCell d={d} i={i} /></th>
                        <td>{r.extra_days} days</td>
                        <td>{money(r.price_cents, r.currency)}</td>
                        <td className="mono">{shortDate(localDay(r.created_at))}</td>
                        <td><div className="row" style={{ gap: 6, flexWrap: "nowrap" }}><CopyButton url={r.renewal_url} />{mail && <a className="btn ghost sm" href={mail}>Email</a>}</div></td>
                      </tr>
                    ); })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {done.length > 0 && (
            <section aria-labelledby="done-h" className="grid">
              <h2 id="done-h">Finished</h2>
              <div style={{ overflowX: "auto" }}>
                <table className="t sm-hide-24">
                  <thead><tr><th scope="col" style={{ width: "36%" }}>Video</th><th scope="col">Extra time</th><th scope="col">Price</th><th scope="col">Sent</th><th scope="col">Result</th></tr></thead>
                  <tbody>
                    {done.map(({ d, i, r }) => (
                      <tr key={r.id}>
                        <th scope="row"><DealCell d={d} i={i} /></th>
                        <td>{r.extra_days} days</td>
                        <td>{money(r.price_cents, r.currency)}</td>
                        <td className="mono">{shortDate(localDay(r.created_at))}</td>
                        <td><span className={STATUS[r.status].cls}>{STATUS[r.status].text}{r.paid_at ? ` ${shortDate(localDay(r.paid_at))}` : ""}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
