import Link from "next/link";
import { STAGES } from "@/components/client";

export default function DealCell({ d, i }: { d: { id: string; title: string; brand: { name: string }; cover?: string | null }; i: number }) {
  const s = STAGES[i % STAGES.length];
  return (
    <Link href={`/app/deals/${d.id}`} className="t-video">
      {d.cover
        ? <span aria-hidden="true" className="t-thumb vid-thumb"><img src={d.cover} alt="" loading="lazy" /><i className="play" /></span>
        : <span aria-hidden="true" className="t-thumb" style={{ background: s.bg }}><svg viewBox="0 0 60 80" width="16" height="22"><path d={s.d} fill={s.ink} /></svg></span>}
      <span className="t-name"><b>{d.brand.name}</b><span>{d.title}</span></span>
    </Link>
  );
}
