import Link from "next/link";
import { Logo } from "@/components/AppShell";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="wrap pub">
      <div className="top"><Logo /></div>
      <div className="card empty">
        <h1>This page isn't here</h1>
        <p className="muted">The link may be old, or the deal was removed.</p>
        <div className="row-actions"><Link className="btn" href="/app">Go to your deals</Link><Link className="btn ghost" href="/">Pactia home</Link></div>
      </div>
    </main>
  );
}
