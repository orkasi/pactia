"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Deal, api, errorText, money, shortDate, STAGES, totals, USAGE_LABEL } from "@/components/client";
import DealCell from "@/components/DealCell";
import Skeleton from "@/components/Skeleton";
import { paidItems } from "@/components/income";

type Me = { email: string | null; name: string | null; plan: string; deals_used: number; deal_limit: number | null; payments: string };

function status(d: Deal): { cls: string; text: string } {
  const open = d.renewals?.some((r) => r.status === "open");
  switch (d.phase) {
    case "ending": return open ? { cls: "tag", text: "Offer sent" } : { cls: "tag bad", text: "Ending" };
    case "ended": return open ? { cls: "tag", text: "Offer sent" } : d.links?.some((l) => l.after_end) ? { cls: "tag bad", text: "Ended, still live" } : { cls: "tag warn", text: "Ended" };
    case "active": return d.extra_days > 0 ? { cls: "tag ok", text: "Renewed" } : { cls: "tag ok", text: "Running" };
    case "not_started": return { cls: "tag", text: "Starts " + shortDate(d.start_date) };
    case "cancelled": return { cls: "tag", text: "Cancelled" };
    default: return d.status === "sent" ? { cls: "tag", text: d.opened_at ? "Opened by brand" : "Sent to brand" } : { cls: "tag", text: "Not signed" };
  }
}

type Need = "ending" | "live" | "opened" | "late";

function need(d: Deal): Need | null {
  if (d.fee_late) return "late";
  if (d.phase === "ending") return "ending";
  if (d.phase === "ended" && d.links?.some((l) => l.after_end)) return "live";
  if (d.status === "sent" && d.opened_at) return "opened";
  return null;
}

const GROUPS = [
  { key: "all", label: "All" }, { key: "running", label: "Running" }, { key: "ending", label: "Ending" },
  { key: "ended", label: "Ended" }, { key: "unsigned", label: "Not signed" },
] as const;
const order = (d: Deal) => d.phase === "cancelled" ? 3 : !d.signed_at ? 2 : d.phase === "ended" ? 1 : 0;
function byEnd(a: Deal, b: Deal) {
  const oa = order(a), ob = order(b);
  if (oa !== ob) return oa - ob;
  return oa === 1 ? b.end_date.localeCompare(a.end_date) : a.end_date.localeCompare(b.end_date);
}

const group = (d: Deal) => ({ ending: "ending", ended: "ended", active: "running", not_started: "running", draft: "unsigned" } as Record<string, string>)[d.phase] || "cancelled";

function SoonCard({ d, i, kind }: { d: Deal; i: number; kind: Need }) {
  const s = STAGES[i % STAGES.length];
  const total = Math.max(1, d.remind_days || 30);
  const off = Math.round(163 * (1 - Math.min(1, Math.max(0, d.days_left / total))));
  const open = d.renewals?.some((r) => r.status === "open");
  const price = money(d.renewal_cents, d.currency);
  const cta = kind === "late" ? "Open deal" : open ? "Offer sent, waiting" : kind === "opened" ? "Open deal" : price ? (kind === "live" ? `Ask for ${price}` : `Send ${price} renewal`) : "Open deal";
  const note = kind === "late" ? `${money(d.fee_cents, d.currency)} fee not paid` : kind === "ending" ? `Ends ${shortDate(d.end_date)}` : kind === "live" ? `Ended ${shortDate(d.end_date)}, still live` : "Opened, not signed yet";
  return (
    <article className="soon">
      <div className="soon-stage" aria-hidden="true" style={{ background: s.bg }}>
        <div className={d.cover ? "soon-phone vid-thumb" : "soon-phone"} style={{ animationDuration: `${5 + i}s` }}>
          {d.cover
            ? <><img src={d.cover} alt="" /><i className="play" /></>
            : <svg viewBox="0 0 60 80" className="soon-prod" style={{ animationDuration: `${3 + i * 0.6}s` }}><path d={s.d} fill={s.ink} /></svg>}
          <div className="soon-bar"><div /></div>
        </div>
        {kind === "ending" && (
          <span className="soon-ring">
            <svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" style={{ fill: "var(--panel)" }} /><circle cx="32" cy="32" r="26" fill="none" style={{ stroke: "var(--line)" }} strokeWidth="5" /><circle cx="32" cy="32" r="26" fill="none" stroke="#7b5cff" strokeWidth="5" strokeLinecap="round" strokeDasharray="163" style={{ strokeDashoffset: off, ["--to" as string]: off } as React.CSSProperties} /></svg>
            <span>{Math.max(0, d.days_left)}<small>d</small></span>
          </span>
        )}
      </div>
      <div className="soon-body">
        <div className="soon-title"><b>{d.brand.name}</b><span>{USAGE_LABEL[d.usage_type]}</span></div>
        <span className={kind === "live" || kind === "late" ? "tag bad" : kind === "ending" ? "tag warn" : "tag"} style={{ alignSelf: "flex-start" }}>{note}</span>
        <Link href={`/app/deals/${d.id}`} className={!open && kind !== "opened" && kind !== "late" && price && i === 0 ? "soon-cta hot" : "soon-cta"}>{cta}</Link>
      </div>
    </article>
  );
}

function Strip({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const drag = useRef({ on: false, x: 0, left: 0, moved: false });
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMore(el.scrollWidth > el.clientWidth + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const end = () => { drag.current.on = false; ref.current?.classList.remove("dragging"); };
  return (
    <section ref={ref} aria-label="Needs you" className="soon-row" data-more={more || undefined}
      onPointerDown={(e) => { if (more && e.pointerType === "mouse" && e.button === 0) drag.current = { on: true, x: e.clientX, left: ref.current!.scrollLeft, moved: false }; }}
      onPointerMove={(e) => {
        const g = drag.current, el = ref.current!;
        if (!g.on) return;
        const dx = e.clientX - g.x;
        if (!g.moved && Math.abs(dx) > 5) { g.moved = true; el.classList.add("dragging"); el.setPointerCapture(e.pointerId); }
        if (g.moved) el.scrollLeft = g.left - dx;
      }}
      onPointerUp={end} onPointerCancel={end} onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e) => { if (drag.current.moved) { e.preventDefault(); e.stopPropagation(); drag.current.moved = false; } }}>
      {children}
    </section>
  );
}

export default function Dashboard({ expired }: { expired: boolean }) {
  const [me, setMe] = useState<Me | null>(null);
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [today, setToday] = useState("");
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const load = () => api<{ deals: Deal[] }>("/api/deals").then((r) => setDeals(r.deals));

  useEffect(() => {
    setToday(new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" }));
    api<Me>("/api/me").then(setMe);
    load();
  }, []);

  async function sample(method: "POST" | "DELETE") {
    setBusy(true);
    try { await api("/api/sample", { method }); await load(); } finally { setBusy(false); }
  }

  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const rank = { late: 0, live: 1, ending: 2, opened: 3 };
  const needs = (deals || []).flatMap((d) => { const k = need(d); return k ? [{ d, k }] : []; }).sort((a, b) => rank[a.k] - rank[b.k]);
  const count = (key: string) => (deals || []).filter((d) => key === "all" ? d.phase !== "cancelled" : group(d) === key).length;
  const hasSample = (deals || []).some((d) => d.sample);
  const shown = (deals || []).filter((d) => (filter === "all" || group(d) === filter) && `${d.brand.name} ${d.title}`.toLowerCase().includes(q.trim().toLowerCase())).sort(byEnd);
  const renewable = totals((deals || []).filter((d) => d.phase === "ending" || (d.phase === "ended" && d.days_left > -31)).map((d) => ({ price_cents: d.renewal_cents || 0, currency: d.currency })));
  const title = deals === null ? "" : needs.length ? `${needs.length} deal${needs.length === 1 ? " needs" : "s need"} you` : deals.length ? "Your deals" : "Add your first deal";

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ dev_link: string | null }>("/api/auth/magic", { body: { email } });
      setMsg("Check your email for a sign-in link."); setDevLink(r.dev_link);
    } catch (err) { setMsg(errorText(err)); }
  }

  return (
    <>
      <div className="page-head">
        <div><span className="eyebrow">{today}</span><h1>{title || " "}</h1>{renewable && <div className="muted">{renewable} you can renew this month</div>}</div>
        <Link className="btn" href="/app/deals/new">+ Add deal</Link>
      </div>

      {expired && <div className="note">That sign-in link has expired or was already used. <Link href="/login">Get a new one</Link></div>}

      {deals === null && <Skeleton head={false} />}

      {deals && deals.length > 0 && (
        <section className="stats" aria-label="Overview">
          <div className="stat"><span>Running</span><b>{count("running")}</b></div>
          <div className="stat"><span>Ending in 30 days</span><b>{deals.filter((d) => d.status === "signed" && d.days_left >= 0 && d.days_left <= 30).length}</b></div>
          <div className="stat"><span>Earned so far</span><b>{totals(deals.flatMap(paidItems)) || money(0)}</b></div>
        </section>
      )}

      {needs.length > 0 && (
        <Strip>{needs.map(({ d, k }, i) => <SoonCard key={d.id} d={d} i={i} kind={k} />)}</Strip>
      )}

      {deals?.length === 0 && (
        <div className="card empty">
          <h2>No deals yet</h2>
          <p className="muted">Add a brand deal and Pactia keeps track of how long the brand can use your video.</p>
          <div className="row-actions">
            <Link className="btn" href="/app/deals/new">Add your first deal</Link>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => sample("POST")}>Try with sample data</button>
          </div>
        </div>
      )}

      {hasSample && (
        <div className="sample-bar">
          <span>You're looking at sample deals.</span>
          <button type="button" className="link" disabled={busy} onClick={() => sample("DELETE")}>Remove sample deals</button>
        </div>
      )}

      {deals && deals.length > 0 && (
        <section aria-label="All deals" className="grid">
          <div className="filters">
            <div className="chips" role="group" aria-label="Filter deals">
              {GROUPS.map((g) => { const n = count(g.key); return (g.key === "all" || n > 0) && (
                <button key={g.key} type="button" className={filter === g.key ? "chip on" : "chip"} aria-pressed={filter === g.key} onClick={() => setFilter(g.key)}>{g.label}<em>{n}</em></button>
              ); })}
            </div>
            <input type="search" className="search" placeholder="Search brands or videos" aria-label="Search deals" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="t sm-hide-24">
              <thead><tr><th scope="col" style={{ width: "36%" }}>Video</th><th scope="col">Rights</th><th scope="col">Ends</th><th scope="col">Fee</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {shown.map((d, i) => {
                  const st = status(d);
                  return (
                    <tr key={d.id} className="row-link" onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) router.push(`/app/deals/${d.id}`); }}>
                      <th scope="row"><DealCell d={d} i={i} /></th>
                      <td>{USAGE_LABEL[d.usage_type]}</td>
                      <td className="mono">{shortDate(d.end_date)}</td>
                      <td>{money(d.fee_cents, d.currency) || "None"}</td>
                      <td><span className={st.cls}>{st.text}</span></td>
                    </tr>
                  );
                })}
                {shown.length === 0 && <tr><td colSpan={5} className="muted">No deals match.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="exports">
            <a href="/api/deals/calendar" download>Add end dates to your calendar</a>
            <a href="/api/deals/export" download>Download as CSV</a>
          </div>
        </section>
      )}

      {me && !me.email && (
        <form className="card" onSubmit={sendLink}>
          <h2>Save your deals</h2>
          <p className="muted" style={{ marginTop: 0 }}>Add your email to get reminders and open Pactia on any device.</p>
          <div className="copy"><input type="email" required autoComplete="email" aria-label="Email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /><button className="btn">Send link</button></div>
          {msg && <p className="muted">{msg}</p>}
          {devLink && <p className="note">No mail server is set up, so here is the link: <a href={devLink}>sign in</a></p>}
        </form>
      )}
      {me?.email && <p className="muted" style={{ fontSize: 14, margin: 0 }}>Signed in as {me.email}</p>}
    </>
  );
}
