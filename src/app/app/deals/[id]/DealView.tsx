"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { type Deal, type MailKind, amountError, api, brandMail, errorText, fullDate, localDay, localTime, money, PAY_LABEL, phasePill, platformList, toCents, USAGE_LABEL } from "@/components/client";
import Skeleton from "@/components/Skeleton";

function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copy"><input readOnly aria-label="Link" value={url} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn ghost" onClick={() => { navigator.clipboard?.writeText(url); setDone(true); }}>{done ? "Copied" : "Copy"}</button></div>
  );
}

const LINK_STATE: Record<string, { cls: string; text: string }> = {
  live: { cls: "pill ok", text: "Live" }, removed: { cls: "pill bad", text: "Removed" },
  unknown: { cls: "pill", text: "Couldn't check" }, unchecked: { cls: "pill", text: "Not checked yet" },
};

type Mail = { kind: MailKind; url?: string | null; extra?: { days?: number; price?: string } };

function BrandMail({ d, mail, onSent }: { d: Deal; mail: Mail; onSent: (signUrl?: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const go = async (fn: () => Promise<string>) => {
    setBusy(true); setNote(null);
    try { setNote({ ok: true, text: await fn() }); } catch (e) { setNote({ ok: false, text: errorText(e) }); }
    setBusy(false);
  };
  const send = () => go(async () => {
    const r = await api<{ sent_to: string; sample: boolean; sign_url?: string }>(`/api/deals/${d.id}/email`, { body: mail });
    await onSent(r.sign_url);
    return r.sample ? `This is a sample, so nothing went out. On a real deal it goes to ${r.sent_to} and replies come to you.` : `Sent to ${r.sent_to}. Replies go to you.`;
  });
  const save = (e: React.FormEvent) => { e.preventDefault(); go(async () => { await api(`/api/brands/${d.brand.id}`, { method: "PATCH", body: { contact_email: email.trim() } }); await onSent(); return "Saved."; }); };
  const mailto = mail.url !== null && brandMail(mail.kind, d, mail.url ?? null, mail.extra);
  return (
    <div className="grid" style={{ gap: 8 }}>
      {d.brand.contact_email ? (
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm" disabled={busy} onClick={send}>{busy ? "Sending…" : `Email ${d.brand.name} via Pactia`}</button>
          {mailto && <a className="btn ghost sm" href={mailto}>Use my own email</a>}
        </div>
      ) : (
        <form className="row" style={{ gap: 8 }} onSubmit={save}>
          <input type="email" required maxLength={200} placeholder={`${d.brand.name}'s email`} aria-label={`${d.brand.name}'s email`} value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn ghost sm" disabled={busy}>Save email</button>
        </form>
      )}
      {note && <div className={note.ok ? "muted" : "err"} style={{ fontSize: 14 }}>{note.text}</div>}
    </div>
  );
}

const EVENT_LABEL: Record<string, string> = {
  "deal.created": "Deal added", "deal.updated": "Deal edited", "deal.sent": "Signing link made", "deal.opened": "Opened by the brand",
  "deal.signed": "Signed by the brand", "deal.cancelled": "Deal cancelled", "link.added": "Link added", "link.removed": "Link removed",
  "link.live": "Video live", "link.down": "Video taken down", "link.after_end": "Still up after the end date",
  "renewal.created": "Renewal link made", "renewal.paid": "Renewal paid", "renewal.declined": "Renewal declined",
  "renewal.cancelled": "Renewal replaced", "reminder.sent": "Reminder emailed", "fee.paid": "Fee paid", "fee.unmarked": "Fee marked as not paid",
  "fee.paid_twice": "Fee paid twice, refund one", "renewal.paid_closed": "Closed renewal paid, refund it", "brand.emailed": "Emailed the brand via Pactia",
};

function Timeline({ d }: { d: Deal }) {
  if (d.status !== "signed" || d.phase === "cancelled") return null;
  const total = Math.max(1, d.total_days);
  const done = Math.min(1, Math.max(0, (total - d.days_left) / total));
  const base = Math.min(1, d.usage_days / total);
  const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
  return (
    <div className="tl" aria-label={`Day ${Math.min(total, total - d.days_left)} of ${total}`}>
      <div className="tl-track">
        <span className="tl-base" style={{ width: pct(base) }} />
        {d.extra_days > 0 && <span className="tl-extra" style={{ left: pct(base), width: pct(1 - base) }} />}
        <span className="tl-done" style={{ width: pct(done) }} />
        {d.phase !== "ended" && d.phase !== "not_started" && <span className="tl-now" style={{ left: pct(done), ["--p" as string]: done }}><em>Today</em></span>}
      </div>
      <div className="tl-legend"><span>{fullDate(d.start_date)}</span>{d.extra_days > 0 && <span className="tl-key">Renewed +{d.extra_days} days</span>}<span>{fullDate(d.end_date)}</span></div>
    </div>
  );
}

type Step = { text: string; action?: { label: string; run: () => void }; copy?: string | null; mail?: Mail | null };

export default function DealView({ id }: { id: string }) {
  const [d, setD] = useState<Deal | null>(null);
  const [events, setEvents] = useState<{ type: string; created_at: string }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [signUrl, setSignUrl] = useState<string | null>(null);
  const [link, setLink] = useState({ url: "", kind: "creator_post" });
  const [pages, setPages] = useState(false);
  const [ren, setRen] = useState({ days: "30", price: "" });
  const [renErr, setRenErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const deal = await api<Deal>(`/api/deals/${id}`); setD(deal);
      setRen((r) => ({ ...r, price: r.price || (deal.renewal_cents ? String(deal.renewal_cents / 100) : "") }));
      setEvents((await api<{ events: { type: string; created_at: string }[] }>(`/api/deals/${id}/events`)).events);
    } catch (e) { setErr(errorText(e)); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (d) document.title = `${d.brand.name}: ${d.title} · Pactia`; }, [d]);

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key); setErr(null);
    try { await fn(); await load(); } catch (e) { setErr(errorText(e)); }
    setBusy(null);
  }

  if (!d) return <Skeleton err={err} rows={4} />;
  const p = phasePill(d.phase, d.days_left);
  const openRenewal = d.renewals.find((r) => r.status === "open");
  const sendLink = () => run("send", async () => setSignUrl((await api<{ sign_url: string }>(`/api/deals/${id}/send`, { method: "POST" })).sign_url));
  const renew = (days: string, price: string) => {
    const cents = toCents(price);
    const bad = !/^\d+$/.test(days.trim()) || +days < 1 || +days > 365 ? "A renewal can add from 1 to 365 days." : cents === undefined ? "Add a price." : amountError("The price", cents, 100);
    setRenErr(bad);
    if (bad) return;
    run("renew", () => api(`/api/deals/${id}/renewals`, { body: { extra_days: Number(days), price_cents: cents } }));
  };
  const jump = (el: string) => { const t = document.getElementById(el); t?.scrollIntoView({ behavior: "smooth", block: "center" }); t?.querySelector<HTMLElement>("input")?.focus(); };
  const cents = d.renewal_cents;
  const price = money(cents, d.currency);
  const stillUp = d.links.some((l) => l.after_end);
  const fee = money(d.fee_cents, d.currency);
  const owed = d.status === "signed" && d.fee_cents > 0 && !d.fee_paid_at;
  const markPaid = (paid: boolean) => run("fee", () => api(`/api/deals/${id}/fee`, { body: { paid } }));
  const feeStep = (late: boolean): Step => ({
    text: late && d.fee_due_date ? `${d.brand.name} hasn't paid the ${fee} fee. It was due on ${fullDate(d.fee_due_date)}.` : `Waiting for ${d.brand.name} to pay the ${fee} fee${d.fee_due_date ? ` by ${fullDate(d.fee_due_date)}` : ""}.`,
    action: d.pay_method === "card" ? undefined : { label: "Mark as paid", run: () => markPaid(true) },
    copy: d.pay_url,
    mail: late ? { kind: "fee", url: d.pay_url ?? undefined } : null,
  });

  const asReal = d.sample && !signUrl ? " This is a sample deal. A signing link makes it one of your real deals." : "";
  const step: Step | null =
    d.status === "cancelled" ? null
    : d.status === "draft" ? { text: `Send ${d.brand.name} the terms. They sign with their name, no account needed.${asReal}`, action: signUrl ? undefined : { label: "Get signing link", run: sendLink }, copy: signUrl, mail: { kind: "sign", url: signUrl } }
    : d.status === "sent" ? { text: (d.opened_at ? `${d.brand.name} opened the terms on ${fullDate(localDay(d.opened_at))} and hasn't signed yet.` : `Sent. ${d.brand.name} hasn't opened the terms yet.`) + asReal, action: signUrl ? undefined : { label: "Make a new signing link", run: sendLink }, copy: signUrl, mail: { kind: "sign", url: signUrl } }
    : owed && d.fee_late ? feeStep(true)
    : openRenewal ? { text: `${d.brand.name} has an offer for ${openRenewal.extra_days} more days at ${money(openRenewal.price_cents, openRenewal.currency)}. Send them the link.`, copy: openRenewal.renewal_url, mail: { kind: "renewal", url: openRenewal.renewal_url, extra: { days: openRenewal.extra_days, price: money(openRenewal.price_cents, openRenewal.currency) } } }
    : d.phase === "ending" || d.phase === "ended" ? {
        text: d.phase === "ending" ? `Rights end on ${fullDate(d.end_date)}.` : stillUp ? `Rights ended on ${fullDate(d.end_date)} and the brand's post is still up.` : `Rights ended on ${fullDate(d.end_date)}.`,
        action: cents ? { label: `Send ${price} renewal`, run: () => renew("30", String(cents / 100)) } : { label: "Make a renewal offer", run: () => jump("renewal") } }
    : owed ? feeStep(false)
    : d.links.length === 0 ? { text: "Add the link to your video so Pactia can check it.", action: { label: "Add a link", run: () => jump("links") } }
    : null;

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head">
        <div><Link href="/app" className="eyebrow" style={{ textDecoration: "none" }}>← All deals</Link><h1><Link href={`/app/brands/${d.brand.id}`} className="h-link">{d.brand.name}</Link></h1><div className="muted">{USAGE_LABEL[d.usage_type]} · {d.title}</div></div>
        <span className={p.cls} style={{ fontSize: 14 }}>{p.text}</span>
      </div>
      {err && <div className="err">{err}</div>}

      {step && (
        <div className="card next">
          <p>{step.text}</p>
          {step.action && <button className="btn acc" disabled={!!busy} onClick={step.action.run}>{step.action.label}</button>}
          {step.copy && <CopyLink url={step.copy} />}
          {step.mail && <BrandMail d={d} mail={step.mail} onSent={async (u) => { if (u) setSignUrl(u); await load(); }} />}
        </div>
      )}

      <div className={d.cover ? "card deal-top" : "card grid"}>
        {d.cover && <div className="vid" aria-hidden="true"><img src={d.cover} alt="" /><i className="play" /><div className="soon-bar"><div /></div></div>}
        <div className={d.cover ? "grid" : undefined} style={d.cover ? { flex: 1, minWidth: 0 } : { display: "contents" }}>
        <div className="facts">
          <div><div>Starts</div><b>{fullDate(d.start_date)}</b></div>
          <div><div>Ends</div><b>{fullDate(d.end_date)}</b>{d.extra_days > 0 && <span className="muted"> (+{d.extra_days} days)</span>}</div>
          <div><div>Fee</div><b>{money(d.fee_cents, d.currency) || "None"}</b></div>
          <div><div>Platforms</div><b>{platformList(d.platforms)}</b></div>
        </div>
        <Timeline d={d} />
        </div>
      </div>

      <div className="card grid">
        <h2>Terms</h2>
        {d.status === "signed" ? (
          <p style={{ margin: 0 }}>Signed by {d.signer_name} on {d.signed_at && fullDate(localDay(d.signed_at))}. <Link href={`/app/deals/${id}/proof`}>See the signed copy</Link></p>
        ) : d.status === "cancelled" ? <p className="muted" style={{ margin: 0 }}>This deal is cancelled.</p> : (
          <>
            <p className="muted" style={{ margin: 0 }}>{d.status === "sent" ? "Not signed yet." : "Not sent yet."} You can still change the terms.</p>
            <div><Link className="btn ghost sm" href={`/app/deals/${id}/edit`}>Edit terms</Link></div>
          </>
        )}
      </div>

      {d.fee_cents > 0 && (
        <div className="card grid">
          <h2>Payment</h2>
          <p style={{ margin: 0 }}>{fee}{d.pay_method ? ` · ${PAY_LABEL[d.pay_method]}` : ""}{d.fee_due_date ? ` · due ${fullDate(d.fee_due_date)}` : d.pay_within_days != null ? ` · within ${d.pay_within_days} days of signing` : ""}</p>
          {d.pay_details && <p className="muted" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{d.pay_details}</p>}
          {d.fee_paid_at ? (
            <div className="row">
              <span className="pill ok">{d.fee_paid_via === "card" ? "Paid by card" : "Paid"} {fullDate(localDay(d.fee_paid_at))}</span>
              {d.fee_paid_via === "marked" && <button className="btn ghost sm" disabled={!!busy} onClick={() => markPaid(false)}>Mark as not paid</button>}
            </div>
          ) : d.status === "signed" ? (
            <div className="row">
              <span className={d.fee_late ? "pill bad" : "pill warn"}>{d.fee_late ? "Late" : "Not paid yet"}</span>
              <button className="btn ghost sm" disabled={!!busy} onClick={() => markPaid(true)}>Mark as paid</button>
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>The brand pays after signing.</p>}
        </div>
      )}

      <div className="card grid" id="links">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Tracked while it runs</h2>
          <button className="btn ghost" onClick={() => setPages(true)}>Check {d.brand.name} pages</button>
        </div>
        <p className="muted" style={{ margin: 0 }}>Add the links to your videos and the brand&apos;s posts. We check them constantly.</p>
        {d.links.map((l) => {
          const s = l.after_end ? { cls: "pill bad", text: "Still up after the end" } : LINK_STATE[l.state] || LINK_STATE.unchecked;
          return (
            <div key={l.id} className="deal">
              <div className="grow" style={{ overflow: "hidden" }}><a href={l.url} target="_blank" rel="noreferrer" style={{ fontSize: 14, wordBreak: "break-all" }}>{l.title || l.url}</a>
                <div className="muted" style={{ fontSize: 12 }}>{l.platform} · {l.kind === "brand_post" ? "Brand's post" : l.kind === "ad" ? "Ad" : "Your post"}{l.last_checked_at ? ` · checked ${localTime(l.last_checked_at)}` : ""}</div></div>
              <span className={s.cls}>{s.text}</span>
              <button className="btn ghost" style={{ padding: "6px 10px" }} onClick={() => run("rm", () => api(`/api/deals/${id}/links/${l.id}`, { method: "DELETE" }))} aria-label="Remove link">✕</button>
            </div>
          );
        })}
        <form className="copy multi" onSubmit={(e) => { e.preventDefault(); run("link", async () => { await api(`/api/deals/${id}/links`, { body: link }); setLink({ ...link, url: "" }); }); }}>
          <select value={link.kind} onChange={(e) => setLink({ ...link, kind: e.target.value })} aria-label="Whose post"><option value="creator_post">Your post</option><option value="brand_post">Brand&apos;s post</option><option value="ad">Ad</option></select>
          <input type="url" required aria-label="Post link" placeholder="https://www.tiktok.com/@you/video/…" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
          <button className="btn" disabled={busy === "link"}>Add link</button>
        </form>
        {d.links.length > 0 && <div><button className="btn ghost" disabled={!!busy} onClick={() => run("check", () => api(`/api/deals/${id}/check`, { method: "POST" }))}>{busy === "check" ? "Checking…" : "Check now"}</button></div>}
      </div>

      {d.status === "signed" && (
        <div className="card grid" id="renewal">
          <h2>Renewal</h2>
          {openRenewal && <p className="muted" style={{ margin: 0 }}>A renewal for {openRenewal.extra_days} days at {money(openRenewal.price_cents, openRenewal.currency)} is waiting for the brand. Making a new one replaces it.</p>}
          {d.renewals.filter((r) => r.status === "paid").map((r) => <div key={r.id} className="pill ok">Paid {money(r.price_cents, r.currency)} for {r.extra_days} more days</div>)}
          <form className="row" onSubmit={(e) => { e.preventDefault(); renew(ren.days, ren.price); }}>
            <label>Extra days<input type="number" min={1} max={365} step={1} required value={ren.days} onChange={(e) => setRen({ ...ren, days: e.target.value })} style={{ width: 110 }} /></label>
            <label>Price ({d.currency.toUpperCase()})<input inputMode="decimal" required value={ren.price} onChange={(e) => setRen({ ...ren, price: e.target.value })} style={{ width: 130 }} /></label>
            <button className="btn" style={{ alignSelf: "end" }} disabled={busy === "renew"}>{openRenewal ? "Make a new offer" : "Create renewal link"}</button>
          </form>
          {renErr && <div className="err">{renErr}</div>}
        </div>
      )}

      <div className="card grid">
        <h2>History</h2>
        {events.map((e, i) => <div key={i} className="row" style={{ fontSize: 14 }}><span className="muted" style={{ width: 130 }}>{localTime(e.created_at)}</span>{EVENT_LABEL[e.type] || e.type}</div>)}
      </div>

      <div className="row">
        <Link className="btn ghost" href={`/app/deals/new?from=${id}`}>Duplicate deal</Link>
        {d.status !== "cancelled" && <button className="btn ghost" onClick={() => confirm("Cancel this deal?") && run("cancel", () => api(`/api/deals/${id}`, { method: "PATCH", body: { status: "cancelled" } }))}>Cancel deal</button>}
      </div>

      {pages && (
        <aside className="side">
          <div className="row" style={{ justifyContent: "space-between" }}><h2 style={{ margin: 0 }}>{d.brand.name} pages</h2><button className="btn ghost" onClick={() => setPages(false)}>Close</button></div>
          <p className="muted">Look for your video on the brand&apos;s pages and ad libraries. If you find it, add its link so we keep checking it.</p>
          <div className="grid">{d.brand_pages.map((p) => <a key={p.url} className="deal" href={p.url} target="_blank" rel="noreferrer"><b className="grow">{p.label}</b>↗</a>)}</div>
          {!d.brand.instagram && !d.brand.tiktok && <p className="muted" style={{ fontSize: 13 }}>Add the brand&apos;s Instagram or TikTok handle to get direct links.</p>}
        </aside>
      )}
    </div>
  );
}
