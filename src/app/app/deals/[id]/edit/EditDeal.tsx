"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import DealForm from "@/components/DealForm";
import { type Deal, api } from "@/components/client";
import Skeleton from "@/components/Skeleton";

export default function EditDeal({ id }: { id: string }) {
  const [d, setD] = useState<Deal | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<Deal>(`/api/deals/${id}`).then(setD).catch((e) => setErr(e.message)); }, [id]);
  if (!d) return <Skeleton err={err} />;
  const locked = d.status === "signed" || d.status === "cancelled";
  return (
    <>
      <div className="page-head"><div><Link href={`/app/deals/${id}`} className="eyebrow" style={{ textDecoration: "none" }}>← {d.brand.name}</Link><h1>Edit terms</h1></div></div>
      {locked ? <div className="card muted">{d.status === "signed" ? "Signed terms can't change. Send a renewal instead." : "This deal is cancelled."}</div> : <DealForm deal={d} />}
    </>
  );
}
