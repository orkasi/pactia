"use client";
import { useEffect, useState } from "react";
import { api, money, totals } from "@/components/client";
import { byMonth, unpaid } from "@/components/income";
import Skeleton from "@/components/Skeleton";

const monthName = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export default function Income() {
  const [deals, setDeals] = useState<any[] | null>(null);
  useEffect(() => { api<{ deals: any[] }>("/api/deals").then((r) => setDeals(r.deals)); }, []);
  if (!deals) return <Skeleton title="Income" />;

  const rows = byMonth(deals);
  const year = String(new Date().getUTCFullYear());
  const thisYear = rows.filter((e) => e.month.startsWith(year));
  const top = Math.max(1, ...rows.map((e) => e.fee + e.renewal));
  const sum = (key: "fee" | "renewal" | "all") => totals(thisYear.map((e) => ({ price_cents: key === "all" ? e.fee + e.renewal : e[key], currency: e.currency })));

  return (
    <>
      <div className="page-head"><h1>Income</h1></div>
      <section className="stats" aria-label={`Totals for ${year}`}>
        <div className="stat"><span>Earned in {year}</span><b>{sum("all") || money(0)}</b></div>
        <div className="stat"><span>From deals</span><b>{sum("fee") || money(0)}</b></div>
        <div className="stat"><span>From renewals</span><b>{sum("renewal") || money(0)}</b></div>
        <div className="stat"><span>Waiting to be paid</span><b>{totals(unpaid(deals).map((d) => ({ price_cents: d.fee_cents, currency: d.currency }))) || money(0)}</b></div>
      </section>
      {rows.length === 0 ? (
        <div className="card empty"><b>Nothing here yet.</b><span className="muted">Fees and renewals show up here once they're paid.</span></div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="t sm-hide-23">
            <thead><tr><th scope="col">Month</th><th scope="col">Deals</th><th scope="col">Renewals</th><th scope="col">Total</th><th scope="col" style={{ width: "28%" }}><span className="sr-only">Share</span></th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.month + e.currency}>
                  <th scope="row" style={{ fontWeight: 600 }}>{monthName(e.month)}</th>
                  <td>{money(e.fee, e.currency)}</td>
                  <td>{money(e.renewal, e.currency)}</td>
                  <td><b>{money(e.fee + e.renewal, e.currency)}</b></td>
                  <td><span className="bar" style={{ width: `${Math.round(((e.fee + e.renewal) / top) * 100)}%` }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
