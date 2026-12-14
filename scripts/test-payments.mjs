const B = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
function client() {
  let cookie = "";
  const j = async (path, opts = {}) => {
    const form = opts.form ? new URLSearchParams(opts.form) : null;
    const r = await fetch(B + path, { method: opts.method || (opts.body || form ? "POST" : "GET"), redirect: "manual",
      headers: { ...(form ? { "content-type": "application/x-www-form-urlencoded" } : { "content-type": "application/json" }), cookie },
      body: form ? form.toString() : opts.body ? JSON.stringify(opts.body) : undefined });
    const sc = r.headers.get("set-cookie"); if (sc && sc.includes("pactia_sid")) cookie = sc.split(";")[0];
    const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
    return { s: r.status, d, loc: r.headers.get("location") };
  };
  return j;
}
const day = (o) => new Date(Date.now() + o * 864e5).toISOString().slice(0, 10);
const local = (u) => u.replace(/^https?:\/\/[^/]+/, "");
const q = (u) => Object.fromEntries(new URL(u).searchParams);
async function signIn(j, email) { await j(local((await j("/api/auth/magic", { body: { email } })).d.dev_link)); }
async function signedDeal(j, extra = {}) {
  const deal = (await j("/api/deals", { body: { brand: { name: "Glow Labs" }, title: "Serum video", usage_type: "paid_ads", platforms: ["tiktok"], start_date: day(-25), usage_days: 30, fee_cents: 50000, renewal_cents: 15000, ...extra } })).d;
  const tok = (await j(`/api/deals/${deal.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
  await j(`/api/public/sign/${tok}`, { body: { name: "Ana Brand", email: "ana@glow.test", agree: true } });
  return deal.id;
}
async function payMock(j, url, email) {
  const p = q(url);
  return j("/api/mock-checkout", { form: { ...p, email: email || "" } });
}

{
  const j = client(); await j("/api/me");
  const add = await j("/api/sample", { method: "POST" });
  ok(add.s === 200 && add.d.added === 9, "sample: adds 9 deals");
  const again = await j("/api/sample", { method: "POST" });
  ok(again.d.added === 0, "sample: second press adds nothing");
  const me = (await j("/api/me")).d;
  ok(me.deals_used === 0 && me.deal_limit === 3, "sample: does not use the free plan's 3 deals");
  const deals = (await j("/api/deals")).d.deals;
  const main = new Set(["Morning routine video", "Iced latte at home", "Lip tint try-on", "Headphones try-on", "Evening wind-down", "Plant care routine"]);
  const by = Object.fromEntries(deals.filter((d) => main.has(d.title)).map((d) => [d.brand.name, d]));
  ok(deals.length === 9 && deals.every((d) => d.sample), "sample: 9 deals marked as sample");
  const glow = deals.filter((d) => d.brand.name === "Glow Labs");
  ok(glow.length === 3 && new Set(glow.map((d) => d.brand.id)).size === 1 && new Set(deals.map((d) => d.brand.id)).size === 6, "sample: Glow Labs has 3 deals under one brand, 6 brands in all");
  ok(deals.every((d) => d.cover?.startsWith("/img/")), "sample: every deal has a video cover");
  ok(by["Glow Labs"].phase === "ending", "sample: Glow Labs is ending (" + by["Glow Labs"].phase + " " + by["Glow Labs"].days_left + "d)");
  ok(by["Nomad Coffee"].phase === "ended" && by["Nomad Coffee"].links[0].after_end, "sample: Nomad Coffee ended, brand post still up");
  ok(by["Field Beauty"].status === "sent" && !!by["Field Beauty"].opened_at, "sample: Field Beauty opened, not signed");
  ok(by["Kite Audio"].extra_days === 60, "sample: Kite Audio renewed 60 days");
  const pine = by["Pine Studio"].renewals[0];
  ok(pine.status === "open" && pine.renewal_url?.includes("/r/"), "sample: Pine Studio offer waiting, link can be copied");
  ok(by["Glow Labs"].signed_hash?.length === 64, "sample: signed deals have a proof code");
  ok(by["Lumen Candles"].fee_late && !by["Lumen Candles"].fee_paid_at, "sample: Lumen Candles's bank transfer is late");
  ok(by["Glow Labs"].fee_paid_via === "marked" && by["Nomad Coffee"].fee_paid_via === "card", "sample: one fee marked paid, one paid by card");
  ok(by["Field Beauty"].pay_method === "transfer" && !by["Field Beauty"].fee_due_date, "sample: unsigned deal has payment terms, no due date yet");
  ok(deals.every((d) => d.brand.contact_email?.endsWith(".example")), "sample: every brand has an email");
  const sm = await j(`/api/deals/${by["Lumen Candles"].id}/email`, { body: { kind: "fee" } });
  ok(sm.s === 200 && sm.d.sample && sm.d.sent_to === "hello@lumencandles.example", "sample: email button works without sending anything");
  const ev = (await j(`/api/deals/${by["Glow Labs"].id}/events`)).d.events.map((e) => e.type);
  ok(ev.includes("deal.signed") && ev.includes("deal.created"), "sample: history filled");
  const proof = await j(`/api/deals/${by["Glow Labs"].id}/proof`);
  ok(proof.s === 200 && proof.d.record?.signer?.name === "Maya Chen", "sample: signed copy opens");
  const t = pine.renewal_url.split("/r/")[1];
  const co = (await j(`/api/public/renewal/${t}/checkout`, { method: "POST" })).d;
  const paid = await payMock(j, co.url, "noor@pinestudio.example");
  ok(paid.s === 303, "sample: offer link can be paid");
  const after = (await j("/api/deals")).d.deals.find((d) => d.id === by["Pine Studio"].id);
  ok(after.renewals[0].status === "paid" && after.extra_days === 30, "sample: paid offer extends the deal 30 days");
  const del = await j("/api/sample", { method: "DELETE" });
  ok(del.s === 200 && (await j("/api/deals")).d.deals.length === 0, "sample: remove clears them");
  const brands = (await j("/api/brands")).d;
  ok((brands.brands || brands).length === 0, "sample: brands removed too");
}

{
  const j = client(); await j("/api/me");
  for (let i = 0; i < 3; i++) await j("/api/deals", { body: { brand: { name: "B" + i }, title: "V" + i, usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30, fee_cents: 100 } });
  const fourth = await j("/api/deals", { body: { brand: { name: "B4" }, title: "V4", usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30 } });
  ok(fourth.s === 402 && fourth.d.code === "plan_limit", "free: 4th deal blocked with plan_limit");
  await j("/api/sample", { method: "POST" });
  const withSample = await j("/api/deals", { body: { brand: { name: "B4" }, title: "V4", usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30 } });
  ok(withSample.s === 402, "free: sample deals don't open extra room");
  await j("/api/sample", { method: "DELETE" });
  const anon = await j("/api/billing/checkout", { body: { interval: "month" } });
  ok(anon.s === 400 && /Sign in/.test(anon.d.error), "pro: visitors sign in before buying");
  await signIn(j, "maya@pro.test");
  const co = await j("/api/billing/checkout", { body: { interval: "month" } });
  ok(co.s === 200 && q(co.d.url).kind === "pro", "pro: monthly checkout link");
  const page = await j(local(co.d.url));
  ok(page.s === 200 && page.d.includes("$9 / month") && page.d.includes("No card is charged"), "pro: checkout page shows $9 a month");
  const bad = await j("/api/mock-checkout", { form: { ...q(co.d.url), sig: "x".repeat(32) } });
  ok(bad.s === 400 && (await j("/api/me")).d.plan === "free", "pro: forged signature rejected, still free");
  const otherRef = await j("/api/mock-checkout", { form: { ...q(co.d.url), ref: "usr_someoneelse" } });
  ok(otherRef.s === 400, "pro: can't reuse the link for another account");
  const evil = await j("/api/mock-checkout", { form: { ...q(co.d.url), back: "https://evil.example/x" } });
  ok(evil.s === 303 && new URL(evil.loc).host === new URL(B).host, "pro: never redirects to another site (" + evil.loc + ")");
  const me = (await j("/api/me")).d;
  ok(me.plan === "pro" && me.deal_limit === null, "pro: plan is Pro, no deal limit");
  const now4 = await j("/api/deals", { body: { brand: { name: "B4" }, title: "V4", usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30 } });
  ok(now4.s === 200, "pro: 4th deal allowed after upgrade");
  const again = await j("/api/billing/checkout", { body: { interval: "year" } });
  ok(again.s === 400, "pro: no second subscription");
  const page2 = await j("/app/billing"); ok(page2.s === 200, "pro: billing page loads");
}

{
  const j = client(); await j("/api/me"); await signIn(j, "leo@pro.test");
  const co = await j("/api/billing/checkout", { body: { interval: "year" } });
  ok(q(co.d.url).kind === "pro_year", "pro yearly: checkout link");
  const page = await j(local(co.d.url)); ok(page.d.includes("$60 / year"), "pro yearly: page shows $60 a year");
  const r = await payMock(j, co.d.url);
  ok(r.s === 303 && r.loc.includes("/app/billing") && r.loc.includes("upgraded=1"), "pro yearly: back to billing with upgraded=1");
  ok((await j("/api/me")).d.plan === "pro", "pro yearly: plan is Pro");
}

{
  const j = client(); await j("/api/me");
  const id = await signedDeal(j);
  let d = (await j(`/api/deals/${id}`)).d; const endBefore = d.end_date;
  ok(d.phase === "ending", "renewal: deal is ending (" + d.days_left + "d)");
  const bad1 = await j(`/api/deals/${id}/renewals`, { body: { extra_days: 30, price_cents: 50 } });
  ok(bad1.s === 400, "renewal: price under $1 rejected");
  const bad2 = await j(`/api/deals/${id}/renewals`, { body: { extra_days: 0, price_cents: 15000 } });
  ok(bad2.s === 400, "renewal: 0 days rejected");
  const ren = (await j(`/api/deals/${id}/renewals`, { body: { extra_days: 30, price_cents: 15000 } })).d;
  ok(ren.renewal_url?.includes("/r/"), "renewal: link made");
  const t = ren.renewal_url.split("/r/")[1];
  d = (await j(`/api/deals/${id}`)).d;
  ok(d.renewals[0].renewal_url === ren.renewal_url, "renewal: same link can be copied again from the deal");
  ok((await j("/api/me")).d.open_renewals === 1, "renewal: side menu count 1");
  const brand = client();
  const pub = await brand(`/api/public/renewal/${t}`);
  ok(pub.s === 200 && JSON.stringify(pub.d).includes("15000"), "renewal: brand sees the offer without an account");
  ok((await brand(`/r/${t}`)).s === 200, "renewal: brand page loads");
  const co = (await brand(`/api/public/renewal/${t}/checkout`, { method: "POST" })).d;
  const cp = await brand(local(co.url));
  ok(cp.s === 200 && cp.d.includes("30 more days, $150.00"), "renewal: checkout shows 30 days, $150.00");
  const paid = await payMock(brand, co.url, "ana@glow.test");
  ok(paid.s === 303 && local(paid.loc).startsWith(`/r/${t}`) && paid.loc.includes("paid=1"), "renewal: back to the offer page with paid=1");
  ok((await brand(local(paid.loc))).s === 200, "renewal: paid page loads");
  d = (await j(`/api/deals/${id}`)).d;
  ok(d.renewals[0].status === "paid" && d.renewals[0].paid_at && d.renewals[0].renewal_url === null, "renewal: marked paid, link no longer offered");
  ok(d.extra_days === 30 && Date.parse(d.end_date) - Date.parse(endBefore) === 30 * 864e5, "renewal: end date moved 30 days (" + endBefore + " to " + d.end_date + ")");
  ok(d.phase === "active", "renewal: deal is running again");
  ok((await j("/api/me")).d.open_renewals === 0, "renewal: side menu count back to 0");
  const again = await brand(`/api/public/renewal/${t}/checkout`, { method: "POST" });
  ok(again.s === 400 && /already paid/i.test(again.d.error), "renewal: can't pay twice");
  await payMock(brand, co.url, "ana@glow.test");
  const ev = (await j(`/api/deals/${id}/events`)).d.events.filter((e) => e.type === "renewal.paid");
  d = (await j(`/api/deals/${id}`)).d;
  ok(ev.length === 1 && d.extra_days === 30, "renewal: a repeated payment message is counted once");

  const a = (await j(`/api/deals/${id}/renewals`, { body: { extra_days: 15, price_cents: 8000 } })).d;
  const b = (await j(`/api/deals/${id}/renewals`, { body: { extra_days: 20, price_cents: 9000 } })).d;
  const ta = a.renewal_url.split("/r/")[1], tb = b.renewal_url.split("/r/")[1];
  const ca = await brand(`/api/public/renewal/${ta}/checkout`, { method: "POST" });
  ok(ca.s === 400, "renewal: replaced offer can't be paid");
  d = (await j(`/api/deals/${id}`)).d;
  ok(d.renewals.filter((r) => r.status === "open").length === 1, "renewal: only the newest offer is open");
  await brand(`/api/public/renewal/${tb}/decline`, { method: "POST" });
  d = (await j(`/api/deals/${id}`)).d;
  ok(d.renewals.find((r) => r.extra_days === 20).status === "declined", "renewal: brand can decline");
  const cb = await brand(`/api/public/renewal/${tb}/checkout`, { method: "POST" });
  ok(cb.s === 400, "renewal: declined offer can't be paid");
  ok((await brand(`/api/public/renewal/not-a-real-token`)).s === 404, "renewal: unknown link is 404");

  const deals = (await j("/api/deals")).d.deals;
  const fee = deals.filter((x) => x.signed_at).reduce((n, x) => n + x.fee_cents, 0);
  const renewals = deals.flatMap((x) => x.renewals).filter((r) => r.status === "paid").reduce((n, r) => n + r.price_cents, 0);
  ok(fee === 50000 && renewals === 15000, `income: $${fee / 100} from deals and $${renewals / 100} from renewals`);
  ok((await j("/app/income")).s === 200 && (await j("/app/renewals")).s === 200, "income and renewals pages load");

  const stranger = client(); await stranger("/api/me");
  const st = await stranger(`/api/deals/${id}/renewals`, { body: { extra_days: 30, price_cents: 15000 } });
  ok(st.s === 404, "renewal: another account can't make offers on this deal");
  const unsigned = (await j("/api/deals", { body: { brand: { name: "X" }, title: "Y", usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30 } })).d;
  const un = await j(`/api/deals/${unsigned.id}/renewals`, { body: { extra_days: 30, price_cents: 15000 } });
  ok(un.s === 400, "renewal: unsigned deal can't be renewed");
}
{
  const j = client(); await j("/api/me");
  const base = { brand: { name: "Field Skincare" }, title: "Cream review", usage_type: "paid_ads", platforms: ["tiktok"], start_date: day(0), usage_days: 30, fee_cents: 45000 };
  const noDetails = await j("/api/deals", { body: { ...base, pay_method: "transfer", pay_within_days: 14 } });
  ok(noDetails.s === 400, "fee: bank transfer without bank details rejected");
  const badDays = await j("/api/deals", { body: { ...base, pay_method: "card", pay_within_days: 999 } });
  ok(badDays.s === 400, "fee: 999 days to pay rejected");
  const noFee = (await j("/api/deals", { body: { ...base, fee_cents: 0, pay_method: "card", pay_within_days: 7 } })).d;
  ok(noFee.pay_method === null, "fee: no payment terms stored when there is no fee");

  const deal = (await j("/api/deals", { body: { ...base, pay_method: "card", pay_within_days: 7 } })).d;
  const tok = (await j(`/api/deals/${deal.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
  const brand = client();
  const open = (await brand(`/api/public/sign/${tok}`)).d;
  ok(JSON.stringify(open.terms).includes('"method":"card"') && open.pay_url === null, "fee: brand sees how to pay before signing, no pay link yet");
  const signed = (await brand(`/api/public/sign/${tok}`, { body: { name: "Ana Brand", email: "ana@field.test", agree: true } })).d;
  ok(signed.pay_url?.includes("/p/"), "fee: signing returns the pay link");
  const pt = signed.pay_url.split("/p/")[1];
  let d = (await j(`/api/deals/${deal.id}`)).d;
  ok(d.fee_due_date === day(7) && !d.fee_late && d.pay_url === signed.pay_url, "fee: due in 7 days (" + d.fee_due_date + "), link on the deal");
  const proof = (await j(`/api/deals/${deal.id}/proof`)).d;
  ok(proof.record?.terms?.payment?.method === "card" && proof.record.terms.payment.within_days === 7, "fee: payment terms are inside the signed copy");
  const pub = await brand(`/api/public/pay/${pt}`);
  ok(pub.s === 200 && pub.d.fee_cents === 45000 && !pub.d.paid, "fee: brand sees $450 to pay");
  ok((await brand(`/p/${pt}`)).s === 200, "fee: pay page loads");
  const co = (await brand(`/api/public/pay/${pt}/checkout`, { method: "POST" })).d;
  const cp = await brand(local(co.url));
  ok(cp.s === 200 && cp.d.includes("$450.00"), "fee: checkout shows $450.00");
  const otherDeal = await brand("/api/mock-checkout", { form: { ...q(co.url), ref: "deal_someoneelse" } });
  ok(otherDeal.s === 400, "fee: checkout link can't be reused for another deal");
  const paid = await payMock(brand, co.url, "ana@field.test");
  ok(paid.s === 303 && local(paid.loc).startsWith(`/p/${pt}`), "fee: back to the pay page");
  d = (await j(`/api/deals/${deal.id}`)).d;
  ok(d.fee_paid_at && d.fee_paid_via === "card" && d.pay_url === null, "fee: marked paid by card, link no longer offered");
  ok((await brand(`/api/public/pay/${pt}`)).d.paid, "fee: pay page says paid");
  const twice = await brand(`/api/public/pay/${pt}/checkout`, { method: "POST" });
  ok(twice.s === 400 && /already paid/i.test(twice.d.error), "fee: can't pay twice");
  await payMock(brand, co.url, "ana@field.test");
  const ev = (await j(`/api/deals/${deal.id}/events`)).d.events.filter((e) => e.type === "fee.paid");
  ok(ev.length === 1, "fee: a repeated payment message is counted once");
  const undo = await j(`/api/deals/${deal.id}/fee`, { body: { paid: false } });
  ok(undo.s === 400, "fee: a card payment can't be unmarked");
  ok((await brand(`/api/public/pay/not-a-real-token`)).s === 404, "fee: unknown pay link is 404");

  const g = client(); await g("/api/me");
  const noGrade = await g("/api/deals", { body: { ...base, pay_method: "grade", pay_within_days: 14 } });
  ok(noGrade.s === 400, "fee: Grade without account details rejected");
  const gr = (await g("/api/deals", { body: { ...base, title: "Grade video", pay_method: "grade", pay_details: "me@grade.test", pay_within_days: 14 } })).d;
  const gt = (await g(`/api/deals/${gr.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
  const gs = (await brand(`/api/public/sign/${gt}`, { body: { name: "Ana Brand", email: "ana@field.test", agree: true } })).d;
  const gp = (await g(`/api/deals/${gr.id}/proof`)).d;
  ok(gs.pay_url === null && gp.record?.terms?.payment?.method === "grade" && gp.record.terms.payment.details === "me@grade.test", "fee: Grade terms in the signed copy, no card link");
  await g(`/api/deals/${gr.id}/fee`, { body: { paid: true } });
  ok((await g(`/api/deals/${gr.id}`)).d.fee_paid_via === "marked", "fee: Grade payment marked as paid");

  const tr = (await j("/api/deals", { body: { ...base, title: "Second video", pay_method: "transfer", pay_details: "IBAN on my invoice", pay_within_days: 0 } })).d;
  const before = await j(`/api/deals/${tr.id}/fee`, { body: { paid: true } });
  ok(before.s === 400, "fee: can't mark an unsigned deal as paid");
  const tt = (await j(`/api/deals/${tr.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
  const s2 = (await brand(`/api/public/sign/${tt}`, { body: { name: "Ana Brand", email: "ana@field.test", agree: true } })).d;
  ok(s2.pay_url === null, "fee: no card link for a bank transfer");
  d = (await j(`/api/deals/${tr.id}`)).d;
  ok(d.fee_due_date === day(0) && d.pay_details === "IBAN on my invoice", "fee: due on signing day, bank details kept");
  const stranger = client(); await stranger("/api/me");
  ok((await stranger(`/api/deals/${tr.id}/fee`, { body: { paid: true } })).s === 404, "fee: another account can't mark it");
  await j(`/api/deals/${tr.id}/fee`, { body: { paid: true } });
  d = (await j(`/api/deals/${tr.id}`)).d;
  ok(d.fee_paid_via === "marked", "fee: marked as paid");
  await j(`/api/deals/${tr.id}/fee`, { body: { paid: false } });
  d = (await j(`/api/deals/${tr.id}`)).d;
  ok(!d.fee_paid_at, "fee: mark taken back");
  ok((await j(`/api/deals/${tr.id}`)).d.pay_method === "transfer" && (await j("/app/income")).s === 200, "fee: income page loads");

  const k = client(); await k("/api/me");
  const cx = (await k("/api/deals", { body: { ...base, title: "Third video", pay_method: "card", pay_within_days: 7 } })).d;
  const ct = (await k(`/api/deals/${cx.id}/send`, { method: "POST" })).d.sign_url.split("/s/")[1];
  const cpt = (await brand(`/api/public/sign/${ct}`, { body: { name: "Ana Brand", email: "ana@field.test", agree: true } })).d.pay_url.split("/p/")[1];
  const cco = (await brand(`/api/public/pay/${cpt}/checkout`, { method: "POST" })).d;
  await k(`/api/deals/${cx.id}`, { method: "PATCH", body: { status: "cancelled" } });
  const late = await payMock(brand, cco.url, "ana@field.test");
  ok(late.s === 400 && !(await k(`/api/deals/${cx.id}`)).d.fee_paid_at, "fee: an open checkout closes when the deal is cancelled");
  ok((await brand(`/api/public/pay/${cpt}`)).d.cancelled === true, "fee: a cancelled deal's pay link says it was cancelled");
  ok((await brand(`/api/public/pay/${cpt}/checkout`, { method: "POST" })).s === 400, "fee: a cancelled deal's fee can't be paid");
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
