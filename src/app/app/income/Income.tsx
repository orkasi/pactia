"use client";
import { useEffect, useState } from "react";
import { type Deal, api, money, totals } from "@/components/client";
import { byMonth, unpaid } from "@/components/income";
import Skeleton from "@/components/Skeleton";

function last12(rows: { month: string; currency: string; fee: number; renewal: number }[]) {
  const by = new Map<string, number>();
  for (const e of rows) by.set(e.currency, (by.get(e.currency) || 0) + e.fee + e.renewal);
  const cur = [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "usd";
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7));
  return { cur, months: months.map((m) => rows.find((e) => e.month === m && e.currency === cur) || { month: m, currency: cur, fee: 0, renewal: 0 }) };
}

const monthName = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export default function Income() {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  useEffect(() => { api<{ deals: Deal[] }>("/api/deals").then((r) => setDeals(r.deals)); }, []);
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
      {rows.length > 0 && <Chart rows={rows} />}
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

function Chart({ rows }: { rows: ReturnType<typeof byMonth> }) {
  const { cur, months } = last12(rows);
  const peak = Math.max(1, ...months.map((e) => e.fee + e.renewal));
  return (
    <figure className="card chart" aria-label={`Income per month in ${cur.toUpperCase()}, last 12 months`}>
      <div className="chart-bars">
        {months.map((e) => (
          <div key={e.month} className="chart-col" title={`${monthName(e.month)}: ${money(e.fee + e.renewal, cur)}`}>
            <div className="chart-stack" style={{ height: `${((e.fee + e.renewal) / peak) * 100}%` }}>
              <i className="r" style={{ flexGrow: e.renewal }} /><i style={{ flexGrow: e.fee }} />
            </div>
            <span>{new Date(e.month + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "narrow", timeZone: "UTC" })}</span>
          </div>
        ))}
      </div>
      <figcaption className="chart-key"><span><i />Deals</span><span><i className="r" />Renewals</span><span className="muted">Last 12 months, {cur.toUpperCase()}</span></figcaption>
    </figure>
  );
}
