"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/client";

type Me = { email: string | null; plan: string; deals_used: number; deal_limit: number | null; open_renewals: number };

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Pactia home">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><rect width="22" height="22" rx="7" fill="#1d1530" /><path d="M11 5.5v5.5l3.6 2.2" fill="none" stroke="#c9b8ff" strokeWidth="2" strokeLinecap="round" /></svg>
      pactia
    </Link>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const flip = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try { localStorage.theme = next ? "dark" : "light"; } catch {}
  };
  return <button type="button" onClick={flip} aria-pressed={dark}>{dark ? "Light mode" : "Dark mode"}</button>;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => { api<Me>("/api/me").then(setMe).catch(() => {}); }, [path]);
  const nav = [
    { href: "/app", label: "Deals", on: path === "/app" || (path.startsWith("/app/deals/") && path !== "/app/deals/new") },
    { href: "/app/renewals", label: "Renewals", on: path === "/app/renewals", count: me?.open_renewals },
    { href: "/app/brands", label: "Brands", on: path.startsWith("/app/brands") },
    { href: "/app/income", label: "Income", on: path === "/app/income" },
    { href: "/app/deals/new", label: "Add a deal", on: path === "/app/deals/new" },
    { href: "/app/billing", label: "Plans", on: path === "/app/billing" },
  ];
  return (
    <div className="shell">
      <aside className="side-nav">
        <Logo />
        <nav aria-label="App">
          {nav.map((n) => <Link key={n.href} href={n.href} className={n.on ? "nav on" : "nav"} aria-current={n.on ? "page" : undefined}>{n.label}{n.count ? <span className="nav-count">{n.count}</span> : null}</Link>)}
        </nav>
        {me && me.plan === "free" && me.deal_limit != null && (
          <div className="plan-card">
            <span className="plan-meta">Free plan · {Math.min(me.deals_used, me.deal_limit)} of {me.deal_limit} deals</span>
            <span>Add as many deals as you like with Pro.</span>
            <Link href="/app/billing">See Pro</Link>
          </div>
        )}
        {me?.plan === "pro" && <div className="plan-card"><span className="plan-meta">Pro plan</span><span>No limit on deals.</span></div>}
        {me && (
          <div className="side-foot">
            <ThemeToggle />
            {me.email && <button onClick={async () => { await api("/api/auth/logout", { method: "POST" }); router.push("/login"); }}>Log out</button>}
            <span className="legal-links"><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></span>
          </div>
        )}
      </aside>
      <main className="panel">{me && !me.email && <div className="panel-top"><Link className="btn ghost sm" href="/login">Log in</Link></div>}{children}</main>
    </div>
  );
}
