import Stripe from "stripe";
const stripe = new Stripe("sk_test_dummy");
const B = (process.argv[2] || "http://localhost:3000").replace(/\/$/, ""); const SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_testsecret";
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
let cookie = "";
const j = async (p, o = {}) => { const r = await fetch(B + p, { method: o.method || (o.body ? "POST" : "GET"), redirect: "manual", headers: { "content-type": "application/json", cookie }, body: o.body ? JSON.stringify(o.body) : undefined }); const sc = r.headers.get("set-cookie"); if (sc && sc.includes("pactia_sid")) cookie = sc.split(";")[0]; const t = await r.text(); try { return { s: r.status, d: JSON.parse(t) }; } catch { return { s: r.status, d: t }; } };
let n = 0;
async function send(type, object, id = "evt_test_" + ++n, sigOverride) {
  const payload = JSON.stringify({ id, object: "event", type, data: { object } });
  const header = sigOverride ?? stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  const r = await fetch(B + "/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header, "content-type": "application/json" }, body: payload });
  return { s: r.status, d: await r.text() };
}
const day = (o) => new Date(Date.now() + o * 864e5).toISOString().slice(0, 10);
const deal = (await j("/api/deals", { body: { brand: { name: "Glow Labs" }, title: "Serum", usage_type: "paid_ads", platforms: [], start_date: day(-25), usage_days: 30, fee_cents: 50000, renewal_cents: 15000 } })).d;
const tok = (await j(`/api/deals/${deal.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
await j(`/api/public/sign/${tok}`, { body: { name: "Ana", email: "ana@glow.test", agree: true } });
const ren = (await j(`/api/deals/${deal.id}/renewals`, { body: { extra_days: 30, price_cents: 15000 } })).d;
const mock = await fetch(B + "/api/mock-checkout", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ kind: "renewal", ref: ren.id, sig: "x".repeat(32) }) });
ok(mock.status === 400, "test mode: fake checkout is switched off");
const mp = await fetch(B + "/mock-checkout?kind=pro&ref=x&sig=y"); ok((await mp.text()).includes("Checkout not available"), "test mode: fake checkout page off");

ok((await send("checkout.session.completed", { metadata: { kind: "renewal", renewal_id: ren.id }, payment_status: "paid" }, undefined, "t=1,v1=bad")).s === 400, "webhook: bad signature rejected");
const stale = await send("checkout.session.completed", { metadata: { kind: "renewal", renewal_id: ren.id }, payment_status: "paid" }, undefined,
  stripe.webhooks.generateTestHeaderString({ payload: "{}", secret: SECRET }));
ok(stale.s === 400, "webhook: signature for another body rejected");
let d = (await j(`/api/deals/${deal.id}`)).d; ok(d.renewals[0].status === "open", "webhook: nothing changed by rejected events");

const unpaid = await send("checkout.session.completed", { metadata: { kind: "renewal", renewal_id: ren.id }, payment_status: "unpaid" });
d = (await j(`/api/deals/${deal.id}`)).d; ok(unpaid.s === 200 && d.renewals[0].status === "open", "webhook: unpaid session doesn't mark the renewal");

const ev = "evt_renewal_paid";
const r1 = await send("checkout.session.completed", { metadata: { kind: "renewal", renewal_id: ren.id }, payment_status: "paid", customer_details: { email: "ana@glow.test" } }, ev);
d = (await j(`/api/deals/${deal.id}`)).d;
ok(r1.s === 200 && d.renewals[0].status === "paid" && d.extra_days === 30, "webhook: renewal paid, deal extended 30 days");
const r2 = await send("checkout.session.completed", { metadata: { kind: "renewal", renewal_id: ren.id }, payment_status: "paid" }, ev);
ok(r2.s === 200 && r2.d.includes("duplicate"), "webhook: same event twice is ignored");
const evs = (await j(`/api/deals/${deal.id}/events`)).d.events.filter((e) => e.type === "renewal.paid");
ok(evs.length === 1, "webhook: one payment recorded");

const cardDeal = (await j("/api/deals", { body: { brand: { name: "Kite Audio" }, title: "Try-on", usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30, fee_cents: 90000, pay_method: "card", pay_within_days: 7 } })).d;
const ct = (await j(`/api/deals/${cardDeal.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
await j(`/api/public/sign/${ct}`, { body: { name: "Sam", email: "sam@kite.test", agree: true } });
await send("checkout.session.completed", { metadata: { kind: "fee", deal_id: cardDeal.id }, payment_status: "unpaid" });
d = (await j(`/api/deals/${cardDeal.id}`)).d; ok(!d.fee_paid_at, "webhook: unpaid session doesn't mark the fee");
await send("checkout.session.completed", { metadata: { kind: "fee", deal_id: cardDeal.id }, payment_status: "paid", customer_details: { email: "sam@kite.test" } }, "evt_fee_paid");
await send("checkout.session.completed", { metadata: { kind: "fee", deal_id: cardDeal.id }, payment_status: "paid" }, "evt_fee_paid");
d = (await j(`/api/deals/${cardDeal.id}`)).d;
const fev = (await j(`/api/deals/${cardDeal.id}/events`)).d.events.filter((e) => e.type === "fee.paid");
ok(d.fee_paid_via === "card" && fev.length === 1, "webhook: fee paid by card, recorded once");
const slowDeal = (await j("/api/deals", { body: { brand: { name: "Field Skincare" }, title: "Review", usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30, fee_cents: 40000, currency: "eur", pay_method: "card", pay_within_days: 7 } })).d;
const st = (await j(`/api/deals/${slowDeal.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
await j(`/api/public/sign/${st}`, { body: { name: "Lea", email: "lea@field.test", agree: true } });
await send("checkout.session.completed", { metadata: { kind: "fee", deal_id: slowDeal.id }, payment_status: "unpaid" });
await send("checkout.session.async_payment_succeeded", { metadata: { kind: "fee", deal_id: slowDeal.id }, payment_status: "paid" });
ok(!!(await j(`/api/deals/${slowDeal.id}`)).d.fee_paid_at, "webhook: a bank payment that clears later marks the fee");

const uid = (await j("/api/me")).d.id;
ok(!!uid, "account id known: " + uid);
await send("checkout.session.completed", { metadata: { kind: "pro", user_id: uid }, subscription: "sub_123", customer: "cus_123", payment_status: "paid" });
let me = (await j("/api/me")).d; ok(me.plan === "pro" && me.deal_limit === null, "webhook: Pro after subscription checkout");
await send("customer.subscription.updated", { id: "sub_123", status: "past_due", metadata: { user_id: uid } });
me = (await j("/api/me")).d; ok(me.plan === "pro", "webhook: still Pro while a payment is retried");
await send("customer.subscription.deleted", { id: "sub_123", status: "canceled", metadata: { user_id: uid } });
me = (await j("/api/me")).d; ok(me.plan === "free" && me.deal_limit === 3, "webhook: back to free when the subscription ends");
await send("customer.subscription.updated", { id: "sub_456", status: "active", metadata: { user_id: uid } });
me = (await j("/api/me")).d; ok(me.plan === "pro", "webhook: Pro again when they subscribe again");
const other = await send("customer.subscription.updated", { id: "sub_x", status: "active", metadata: {} });
ok(other.s === 200, "webhook: event for an unknown account doesn't fail");
cookie = "";
await j("/api/auth/magic", { body: { email: "kai@pro.test" } }).then((r) => j(r.d.dev_link.replace(/^https?:\/\/[^/]+/, "")));
const co = await j("/api/billing/checkout", { body: { interval: "month" } });
ok(co.s === 200 || co.s === 502, "checkout: Stripe session or a clear error, never a crash (" + co.s + ")");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
