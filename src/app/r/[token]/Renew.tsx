"use client";
import { useEffect, useState } from "react";
import { api, errorText, fullDate, money, USAGE_LABEL } from "@/components/client";
import Skeleton from "@/components/Skeleton";
type View = { status: string; extra_days: number; price_cents: number; currency: string; deal: { title: string; brand: string; usage_type: string; end_date: string } };

export default function Renew({ token, paid }: { token: string; paid: boolean }) {
  const [d, setD] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api<View>(`/api/public/renewal/${token}`).then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [token]);
  if (err && !d) return <div className="card"><h2>Link not valid</h2><p className="muted">{err}</p></div>;
  if (!d) return <Skeleton head={false} rows={2} />;
  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="doc-head"><h1>Keep using this content</h1><div className="muted">{d.deal.brand} · {d.deal.title}</div></div>
      {(d.status === "paid" || paid) ? <div className="note ok">Paid. Thank you. The new end date is saved for both sides.</div>
        : d.status === "declined" ? <div className="note">This offer is closed. You said you&apos;d stop using the content.</div>
        : d.status !== "open" && <div className="note">This offer is closed and can&apos;t be paid any more.</div>}
      <div className="card grid">
        <p style={{ margin: 0 }}>Your {USAGE_LABEL[d.deal.usage_type]?.toLowerCase()} rights end on <b>{fullDate(d.deal.end_date)}</b>.</p>
        <p style={{ margin: 0, fontSize: 20 }}><b>{d.extra_days} more days</b> for <b>{money(d.price_cents, d.currency)}</b></p>
      </div>
      {d.status === "open" && !paid && <div className="row">
            <button className="btn acc" disabled={busy} onClick={async () => { setBusy(true); try { location.href = (await api<{ url: string }>(`/api/public/renewal/${token}/checkout`, { method: "POST" })).url; } catch (e) { setErr(errorText(e)); setBusy(false); } }}>Pay by card</button>
            <button className="btn ghost" onClick={async () => { await api(`/api/public/renewal/${token}/decline`, { method: "POST" }); load(); }}>We&apos;ll stop using it</button>
          </div>}
      {err && <div className="err">{err}</div>}
    </div>
  );
}
