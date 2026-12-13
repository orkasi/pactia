import { stripeMode } from "@/lib/config";
import { verifyMock } from "@/lib/stripe";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const money = (cents: number, cur: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur.toUpperCase() }).format(cents / 100);

export default async function MockCheckout({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  if (stripeMode() !== "mock" || !verifyMock(sp.kind, sp.ref, sp.sig)) return <main className="wrap"><h1>Checkout not available</h1></main>;
  let line = sp.kind === "pro_year" ? "Pactia Pro, $60 / year" : "Pactia Pro, $9 / month";
  if (sp.kind === "renewal") {
    const r = db.prepare(`SELECT extra_days, price_cents, currency FROM renewals WHERE id = ?`).get(sp.ref) as { extra_days: number; price_cents: number; currency: string } | undefined;
    if (r) line = `${r.extra_days} more days, ${money(r.price_cents, r.currency)}`;
  }
  if (sp.kind === "fee") {
    const d = db.prepare(`SELECT title, fee_cents, currency FROM deals WHERE id = ?`).get(sp.ref) as { title: string; fee_cents: number; currency: string } | undefined;
    if (d) line = `${d.title}, ${money(d.fee_cents, d.currency)}`;
  }
  return (
    <main className="wrap" style={{ maxWidth: 480 }}>
      <div className="card grid">
        <span className="pill warn">Test checkout. No card is charged.</span>
        <h2 style={{ margin: 0 }}>{line}</h2>
        <form method="post" action="/api/mock-checkout" className="grid">
          {["kind", "ref", "sig", "back"].map((k) => <input key={k} type="hidden" name={k} value={sp[k] || ""} />)}
          <label>Email<input name="email" type="email" placeholder="brand@example.com" /></label>
          <label>Card<input disabled value="4242 4242 4242 4242" /></label>
          <button className="btn acc">Pay</button>
        </form>
      </div>
    </main>
  );
}
