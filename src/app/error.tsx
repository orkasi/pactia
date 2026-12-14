"use client";
import Link from "next/link";
import { Logo } from "@/components/AppShell";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <main className="wrap pub">
      <div className="top"><Logo /></div>
      <div className="card empty">
        <h1>Something went wrong</h1>
        <p className="muted">Nothing you saved was lost. Try again in a moment.</p>
        <div className="row-actions"><button type="button" className="btn" onClick={reset}>Try again</button><Link className="btn ghost" href="/app">Go to your deals</Link></div>
      </div>
    </main>
  );
}
