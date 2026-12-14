"use client";
import { useEffect, useState } from "react";
import { type Terms, api, errorText, fullDate, money, payTerms, platformList, USAGE_LABEL } from "@/components/client";
import Skeleton from "@/components/Skeleton";
type View = { status: string; terms: Terms; end_date: string; signed_at: string | null; signer_name: string | null; fee_paid: boolean; pay_url: string | null };

export default function Sign({ token }: { token: string }) {
  const [d, setD] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", email: "", agree: false });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ signed_hash: string; pay_url: string | null } | null>(null);
  useEffect(() => { api<View>(`/api/public/sign/${token}`).then(setD).catch((e) => setErr(e.message)); }, [token]);
  if (err && !d) return <div className="card"><h2>Link not valid</h2><p className="muted">{err}</p></div>;
  if (!d) return <Skeleton head={false} rows={2} />;
  const t = d.terms;
  const signed = d.status === "signed" || done;
  const payUrl = done?.pay_url ?? d.pay_url;
  const head = <div className="doc-head"><h1>{t.title}</h1><div className="muted">{t.creator ? `${t.creator} and ${t.brand}` : `Content deal with ${t.brand}`}</div></div>;
  if (d.status === "cancelled") return <div className="grid" style={{ gap: 18 }}>{head}<div className="note">This deal was cancelled, so there&apos;s nothing to sign.</div></div>;
  const by = d.signer_name || (done && f.name.trim());
  const ended = d.end_date < new Date().toISOString().slice(0, 10);
  return (
    <div className="grid" style={{ gap: 18 }}>
      {head}
      {signed && <div className="note ok">{`Signed${by ? ` by ${by}` : ""}${d.signed_at ? ` on ${fullDate(d.signed_at)}` : ""}. `}{ended ? `The usage period ended on ${fullDate(d.end_date)}.` : "A copy of these terms is kept as proof."}</div>}
      <div className="card grid">
        <div className="facts">
          <div><div>Use</div><b>{USAGE_LABEL[t.usage_type]}</b></div>
          <div><div>Platforms</div><b>{platformList(t.platforms)}</b></div>
          <div><div>From</div><b>{fullDate(t.start_date)}</b></div>
          <div><div>Until</div><b>{fullDate(d.end_date)}</b> <span className="muted">({t.usage_days} days)</span></div>
          <div><div>Fee</div><b>{money(t.fee_cents, t.currency) || "None"}</b></div>
        </div>
        {t.payment && <p style={{ margin: 0 }}><b>Payment:</b> {payTerms(t.payment)}.</p>}
        {t.payment?.details && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.payment.details}</p>}
        {t.renewal_cents != null && <p style={{ margin: 0 }}>After the end date, more time costs {money(t.renewal_cents, t.currency)} for 30 days.</p>}
        {t.notes && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.notes}</p>}
      </div>
      {signed ? (
        <div className="grid">
          <div className="row no-print">
            {payUrl && <a className="btn acc" href={payUrl}>Pay {money(t.fee_cents, t.currency)} by card</a>}
            <button type="button" className="btn ghost" onClick={() => window.print()}>Save a copy</button>
          </div>
          {d.fee_paid && <div className="note ok">The fee is paid.</div>}
        </div>
      ) : (
        <form className="card form" onSubmit={async (e) => { e.preventDefault(); setErr(null); setBusy(true); try { const r = await api<{ signed_hash: string; pay_url?: string | null }>(`/api/public/sign/${token}`, { body: f }); setDone({ signed_hash: r.signed_hash, pay_url: r.pay_url ?? null }); } catch (e) { setErr(errorText(e)); } setBusy(false); }}>
          <label>Your full name<input required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Work email<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="full" style={{ display: "flex", gap: 10, alignItems: "center", color: "var(--ink)", fontWeight: 500 }}>
            <input type="checkbox" required checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} /> I agree to these terms on behalf of {t.brand}.
          </label>
          {err && <div className="err full">{err}</div>}
          <div className="full"><button className="btn acc" disabled={busy}>{busy ? "Signing…" : "Sign"}</button></div>
        </form>
      )}
    </div>
  );
}
