"use client";
import { useEffect, useState } from "react";
import { api, errorText } from "@/components/client";
import Skeleton from "@/components/Skeleton";

export default function Billing({ upgraded }: { upgraded: boolean }) {
  const [me, setMe] = useState<{ plan: string; payments: "live" | "test" | "mock"; subscribed: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [period, setPeriod] = useState<"year" | "month">("year");
  useEffect(() => { api<NonNullable<typeof me>>("/api/me").then(setMe); }, []);
  async function go(path: string, b?: unknown) {
    try { const r = await api<{ url?: string }>(path, { method: "POST", body: b }); if (r.url) location.href = r.url; } catch (e) { setErr(errorText(e)); }
  }
  if (!me) return <Skeleton head={false} rows={2} />;
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 16 }}>
      {upgraded && <div className="note" style={{ gridColumn: "1/-1" }}>You&apos;re on Pro now.</div>}
      <div className="card"><h2>Free</h2><p className="muted">Up to 3 deals, link checks and renewal links.</p><b style={{ fontSize: 28 }}>$0</b>
        {me.plan === "free" && <p className="pill" style={{ marginTop: 14 }}>Your plan</p>}</div>
      <div className="card"><h2>Pro</h2><p className="muted">Everything in Free, with no limit on deals.</p><div className="row" role="radiogroup" aria-label="Billing period" style={{ gap: 4, marginTop: 4, marginBottom: 10 }}>
          {(["month", "year"] as const).map((p) => <button key={p} type="button" role="radio" aria-checked={period === p} className={period === p ? "btn acc" : "btn ghost"} onClick={() => setPeriod(p)}>{p === "month" ? "Monthly" : "Yearly"}</button>)}
        </div>
        <b style={{ fontSize: 28 }}>{period === "year" ? "$5" : "$9"}</b><span className="muted"> a month</span>
        <div className="muted" style={{ fontSize: 14 }}>{period === "year" ? "$60 billed once a year" : "Billed every month"}</div>
        <div style={{ marginTop: 14 }}>{me.plan === "pro"
          ? <><span className="pill ok">Your plan</span> {me.subscribed && <button className="btn ghost" onClick={() => go("/api/billing/portal")}>Manage</button>}</>
          : <button className="btn acc" onClick={() => go("/api/billing/checkout", { interval: period })}>Get Pro</button>}</div>
        {me.payments !== "live" && <p className="muted" style={{ fontSize: 12 }}>Test mode: no real card is charged.</p>}
      </div>
      {err && <div className="err">{err}</div>}
    </div>
  );
}
