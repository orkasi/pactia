"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { type Terms, api, money, payTerms, platformList, USAGE_LABEL } from "@/components/client";
import Skeleton from "@/components/Skeleton";
type Record_ = { record: { terms: Terms; signer: { name: string; email: string }; signed_at: string }; hash: string };

export default function Proof({ id }: { id: string }) {
  const [p, setP] = useState<Record_ | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<Record_>(`/api/deals/${id}/proof`).then(setP).catch((e) => setErr(e.message)); }, [id]);
  if (!p) return <Skeleton err={err} />;
  const { terms: t, signer, signed_at } = p.record;
  const rows: [string, string][] = [
    ["Brand", t.brand], ["Creator", t.creator || "Not set"], ["Use", USAGE_LABEL[t.usage_type]],
    ["Platforms", platformList(t.platforms)], ["From", t.start_date], ["Length", `${t.usage_days} days`],
    ["Fee", money(t.fee_cents, t.currency) || "None"],
    ...(t.payment ? [["Payment", payTerms(t.payment)] as [string, string]] : []),
    ...(t.renewal_cents != null ? [["Renewal", `${money(t.renewal_cents, t.currency)} for 30 days`] as [string, string]] : []),
    ["Signed by", `${signer.name}, ${signer.email}`], ["Signed at", `${signed_at} UTC`],
  ];
  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head">
        <div><Link href={`/app/deals/${id}`} className="eyebrow no-print" style={{ textDecoration: "none" }}>← Back to the deal</Link><h1>{t.title}</h1><div className="muted">Signed copy</div></div>
      </div>
      <div className="card grid">
        {rows.map(([k, v]) => <div key={k} className="row" style={{ gap: 16 }}><span className="muted" style={{ width: 110 }}>{k}</span><b>{v}</b></div>)}
        {t.payment?.details && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.payment.details}</p>}
        {t.notes && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.notes}</p>}
        <p className="muted" style={{ margin: 0, fontSize: 12, wordBreak: "break-all" }}>Proof code {p.hash}</p>
      </div>
      <div className="row no-print">
        <button className="btn" onClick={() => window.print()}>Save as PDF</button>
        <a className="btn ghost" href={`/api/deals/${id}/proof?download`}>Download record</a>
      </div>
    </div>
  );
}
