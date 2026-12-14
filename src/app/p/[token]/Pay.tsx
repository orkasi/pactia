"use client";
import { useEffect, useState } from "react";
import { api, errorText, fullDate, money } from "@/components/client";
import type { publicFee } from "@/lib/fees";
import Skeleton from "@/components/Skeleton";

export default function Pay({ token, paid }: { token: string; paid: boolean }) {
  const [d, setD] = useState<ReturnType<typeof publicFee> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<ReturnType<typeof publicFee>>(`/api/public/pay/${token}`).then(setD).catch((e) => setErr(e.message)); }, [token]);
  if (err && !d) return <div className="card"><h2>Link not valid</h2><p className="muted">{err}</p></div>;
  if (!d) return <Skeleton head={false} rows={2} />;
  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="doc-head"><h1>{d.title}</h1><div className="muted">{d.creator ? `${d.creator} and ${d.brand}` : d.brand}</div></div>
      <div className="card grid">
        <p style={{ margin: 0, fontSize: 20 }}>Fee <b>{money(d.fee_cents, d.currency)}</b></p>
        {d.due_date && !d.paid && <p className="muted" style={{ margin: 0 }}>Due by {fullDate(d.due_date)}</p>}
      </div>
      {d.paid || paid ? <div className="note ok">Paid. Thank you.</div> : d.cancelled ? <div className="note">This deal was cancelled, so there&apos;s nothing to pay.</div> : (
        <div><button className="btn acc" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { location.href = (await api<{ url: string }>(`/api/public/pay/${token}/checkout`, { method: "POST" })).url; } catch (e) { setErr(errorText(e)); setBusy(false); } }}>Pay by card</button></div>
      )}
      {err && <div className="err">{err}</div>}
    </div>
  );
}
