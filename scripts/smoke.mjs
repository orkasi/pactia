const base = process.argv[2] || "http://localhost:3000";
let cookie = "";
async function call(path, { method, body, jar = true, tz } = {}) {
  const res = await fetch(base + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(jar && cookie ? { cookie: tz ? `${cookie}; tz=${tz}` : cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined, redirect: "manual",
  });
  const set = res.headers.get("set-cookie");
  if (jar && set && set.includes("pactia_sid")) cookie = set.split(";")[0];
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } console.log("ok -", m); };

let r = await call("/api/health"); ok(r.status === 200, `health (${r.data.stripe})`);
r = await call("/"); ok(r.headers.get("x-frame-options") === "SAMEORIGIN" && r.headers.get("x-content-type-options") === "nosniff" && r.headers.get("referrer-policy") === "same-origin", "security headers");
r = await call("/api/me"); ok(r.status === 200 && r.data.plan === "free" && cookie, "anonymous session");
const start = new Date(Date.now() - 25 * 86400000).toISOString().slice(0, 10);
r = await call("/api/deals", { body: { brand: { name: "Glow Labs", instagram: "https://instagram.com/glowlabs" }, title: "Serum launch videos", usage_type: "paid_ads", platforms: ["instagram"], start_date: start, usage_days: 30, fee_cents: 40000, renewal_cents: 15000, remind_days: 7 } });
ok(r.status === 200 && r.data.phase === "draft" && r.data.brand.instagram === "glowlabs", "create deal + brand");
const deal = r.data;
ok(deal.brand_pages.some((p) => p.label === "Meta Ad Library"), "brand page links");
r = await call(`/api/deals/${deal.id}`, { method: "PATCH", body: { usage_days: 0 } }); ok(r.status === 400, "validation");
const msg = async (patch) => { const x = await call(`/api/deals/${deal.id}`, { method: "PATCH", body: patch }); return x.status === 400 ? (x.data.issues?.[0]?.message || x.data.error) : null; };
ok((await msg({ fee_cents: -100 })) === "The fee can't be below 0.", "negative fee refused with a clear message");
ok((await msg({ usage_days: 99999 })) === "Usage can last at most 3650 days (10 years).", "too many days refused");
ok((await msg({ start_date: "1900-01-01" })) === "Pick a date between 2000 and 2100.", "absurd start date refused");
ok((await msg({ renewal_cents: 0 })) === "The renewal price must be at least 1, or leave it empty.", "zero renewal price refused");
ok(/at most 30 days/.test(await msg({ remind_days: 60 })), "reminder longer than the deal refused");
r = await call(`/api/deals/${deal.id}/email`, { body: { kind: "sign" } }); ok(r.status === 400 && /Sign in/.test(r.data.error), "guests can't email brands from Pactia");
r = await call(`/api/deals/${deal.id}/send`, { method: "POST" }); ok(r.status === 200 && r.data.sign_url.includes("/s/"), "signing link");
const signTok = r.data.sign_url.split("/s/")[1];
r = await call(`/api/public/sign/${signTok}`, { jar: false }); ok(r.status === 200 && r.data.terms.brand === "Glow Labs", "brand opens terms without a session");
r = await call(`/api/public/sign/${signTok}`, { jar: false, body: { name: "Brand Person", email: "brand@example.com", agree: true } }); ok(r.status === 200 && r.data.signed_hash, "brand signs");
r = await call(`/api/deals/${deal.id}`); ok(r.data.status === "signed" && r.data.phase === "ending" && r.data.days_left === 5, `deal ending (${r.data.days_left} days left)`);
const shift = (tz) => (Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(new Date().toLocaleDateString("en-CA", { timeZone: tz }))) / 86400000;
for (const tz of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "UTC"]) { r = await call(`/api/deals/${deal.id}`, { tz }); ok(r.data.days_left === 5 + shift(tz), `days left in ${tz} (${r.data.days_left})`); }
r = await call(`/api/deals/${deal.id}`, { method: "PATCH", body: { fee_cents: 1 } }); ok(r.status === 400, "signed terms are frozen");
r = await call(`/api/deals/${deal.id}/renewals`, { body: { extra_days: 30, price_cents: 15000 } }); ok(r.status === 200 && r.data.renewal_url.includes("/r/"), "renewal link");
const renTok = r.data.renewal_url.split("/r/")[1];
r = await call(`/api/public/renewal/${renTok}`, { jar: false }); ok(r.data.status === "open" && r.data.price_cents === 15000, "brand opens renewal");
r = await call(`/api/public/renewal/${renTok}/checkout`, { method: "POST", jar: false });
ok(r.status === 200 && r.data.url, "checkout url");
if (r.data.url.includes("/mock-checkout")) {
  const u = new URL(r.data.url);
  const form = new URLSearchParams({ kind: u.searchParams.get("kind"), ref: u.searchParams.get("ref"), sig: u.searchParams.get("sig"), back: u.searchParams.get("back"), email: "brand@example.com" });
  const res = await fetch(base + "/api/mock-checkout", { method: "POST", body: form, redirect: "manual" });
  ok(res.status === 303, "mock payment");
  const bad = await fetch(base + "/api/mock-checkout", { method: "POST", body: new URLSearchParams({ kind: "pro", ref: "usr_x", sig: "nope" }), redirect: "manual" });
  ok(bad.status === 400, "forged payment rejected");
  r = await call(`/api/deals/${deal.id}`); ok(r.data.extra_days === 30 && r.data.days_left === 35 && r.data.phase === "active", "renewal extends the end date");
}
r = await call(`/api/deals/${deal.id}/links`, { body: { url: "https://example.com/definitely-missing-page-404", kind: "creator_post" } });
ok(r.status === 200 && r.data.links.length === 1, `link added (${r.data.links[0]?.state})`);
r = await call("/api/deals/calendar"); ok(r.status === 200 && r.headers.get("content-type").startsWith("text/calendar") && r.data.includes("SUMMARY:Rights end: Glow Labs") && r.data.includes("TRIGGER:-P7D"), "calendar file");
r = await call("/api/deals/export"); ok(r.status === 200 && r.data.split("\r\n")[1].startsWith("Glow Labs,Serum launch videos,Paid ads"), "csv export");
r = await call("/api/deals", { body: { brand: { name: "=Draft Co" }, title: "Teaser, cut 2", usage_type: "organic", start_date: start, usage_days: 30, currency: "eur", fee_cents: 20000, pay_method: "transfer", pay_details: "IBAN" } });
const draft = r.data; ok(draft.currency === "eur", "deal in euros");
r = await call(`/api/deals/${draft.id}/send`, { method: "POST" }); const oldSign = r.data.sign_url.split("/s/")[1];
r = await call(`/api/deals/${draft.id}`, { method: "PATCH", body: { title: "Teaser, cut 3", usage_days: 60, notes: "Credit the creator", fee_cents: 0, pay_method: null, pay_details: null, pay_within_days: null } });
ok(r.status === 200 && r.data.title === "Teaser, cut 3" && r.data.usage_days === 60 && r.data.status === "draft" && r.data.pay_method === null, "edit unsigned terms");
r = await call(`/api/public/sign/${oldSign}`, { jar: false }); ok(r.status === 404, "old signing link stops after an edit");
r = await call("/api/deals/export"); ok(r.data.includes("'=Draft Co") && r.data.includes('"Teaser, cut 3"'), "csv escapes cells");
r = await call(`/api/deals/${draft.id}`, { method: "DELETE" }); ok(r.status === 200, "delete draft");
await call("/api/sample", { method: "POST" });
const sentSample = (await call("/api/deals")).data.deals.find((d) => d.sample && d.status === "sent");
r = await call(`/api/deals/${sentSample.id}/send`, { method: "POST" }); ok(r.status === 200, "sample can be sent");
r = await call("/api/me"); ok(r.data.deals_used === 2, "a sent sample counts as a real deal");
await call(`/api/deals/${sentSample.id}`, { method: "DELETE" });
for (let i = 0; i < 2; i++) await call("/api/deals", { body: { brand: { name: `B${i}` }, title: "x", usage_type: "organic", start_date: start, usage_days: 30 } });
r = await call("/api/deals", { body: { brand: { name: "B3" }, title: "x", usage_type: "organic", start_date: start, usage_days: 30 } }); ok(r.status === 402, "free plan limit");
await call("/api/sample", { method: "DELETE" }); await call("/api/sample", { method: "POST" });
r = await call("/api/deals"); const draftSample = r.data.deals.find((d) => d.sample && d.status === "sent");
r = await call(`/api/deals/${draftSample.id}/send`, { method: "POST" }); ok(r.status === 402, "sending a sample respects the free limit");
await call("/api/sample", { method: "DELETE" });
r = await call("/api/deals"); ok(r.data.deals[0].brand.name === "Glow Labs" || r.data.deals.length === 3, "list deals");
r = await call("/api/auth/magic", { body: { email: "creator@example.com" } }); ok(r.status === 200, "magic link requested");
if (r.data.dev_link) {
  const link = new URL(r.data.dev_link);
  const v = await call(link.pathname + link.search);
  ok(v.status === 307 && String(v.headers.get("location")).includes("signed_in=1"), "magic link signs in");
  r = await call("/api/me"); ok(r.data.email === "creator@example.com" && r.data.deals_used === 3, "anonymous deals kept after sign-in");
  const reused = await call(link.pathname + link.search, { jar: false });
  ok(String(reused.headers.get("location")).includes("link=expired"), "used magic link refused");
  const mail = (id, body) => call(`/api/deals/${id}/email`, { body });
  r = await mail(deal.id, { kind: "fee" }); ok(r.status === 400 && /email first/.test(r.data.error), "brand email asked for before sending");
  r = await call(`/api/brands/${deal.brand.id}`, { method: "PATCH", body: { contact_email: "brand@example.com" } }); ok(r.data.contact_email === "brand@example.com", "brand email saved");
  r = await mail(deal.id, { kind: "renewal" }); ok(r.status === 400 && /no open renewal/.test(r.data.error), "no renewal to email");
  r = await mail(deal.id, { kind: "sign" }); ok(r.status === 400, "signed terms can't be emailed again");
  r = await mail(deal.id, { kind: "fee" }); ok(r.status === 200 && r.data.sent_to === "brand@example.com", "fee reminder emailed via Pactia");
  r = await mail(deal.id, { kind: "fee" }); ok(r.status === 400 && /few minutes ago/.test(r.data.error), "same email can't be sent twice in a row");
  await call(`/api/deals/${deal.id}/renewals`, { body: { extra_days: 15, price_cents: 9000 } });
  r = await mail(deal.id, { kind: "renewal" }); ok(r.status === 200, "renewal offer emailed via Pactia");
  r = await call(`/api/deals/${deal.id}/events`); ok(r.data.events.filter((e) => e.type === "brand.emailed").length === 2, "emails show on the deal's history");
  const drafts = (await call("/api/deals")).data.deals.filter((d) => d.status === "draft");
  for (const d of drafts) await call(`/api/brands/${d.brand.id}`, { method: "PATCH", body: { contact_email: "b@example.com" } });
  r = await mail(drafts[0].id, { kind: "sign" }); ok(r.status === 200 && r.data.sign_url.includes("/s/"), "terms emailed with a new signing link");
  const own = (await call(`/api/deals/${drafts[1].id}/send`, { method: "POST" })).data.sign_url;
  r = await mail(drafts[1].id, { kind: "sign", url: own }); ok(r.data.sign_url === own, "emailing keeps the signing link already shared");
  r = await mail(drafts[1].id, { kind: "sign", url: own.replace(/.$/, "x") }); ok(r.status === 400, "emailing again too soon is refused");
  await call(`/api/deals/${drafts[1].id}`, { method: "PATCH", body: { status: "cancelled" } });
  r = await call(`/api/public/sign/${own.split("/s/")[1]}`, { jar: false }); ok(r.data.status === "cancelled", "a cancelled deal's link says it was cancelled");
  r = await call(`/api/public/sign/${own.split("/s/")[1]}`, { jar: false, body: { name: "Late Person", email: "late@example.com", agree: true } }); ok(r.status === 400, "a cancelled deal can't be signed");
  r = await call(`/api/public/sign/${signTok}`, { jar: false }); ok(r.data.status === "signed" && r.data.signed_at && r.data.signer_name === "Brand Person", "a signed deal's link says who signed and when");
  r = await call(`/api/public/sign/${signTok}`, { jar: false, body: { name: "Other Person", email: "o@example.com", agree: true } }); ok(r.data.already === true, "a signed deal can't be signed twice");
  r = await call("/app?link=expired", { jar: false }); ok(String(r.data).includes("has expired or was already used"), "expired link note shown");
}
r = await fetch(base + "/api/deals", { method: "POST", headers: { origin: "https://evil.example", cookie, "content-type": "application/json" }, body: "{}" });
ok(r.status === 403, "cross-site post blocked");
r = await call("/api/billing/checkout", { method: "POST" }); ok(r.status === 200 && r.data.url, "pro checkout url");
r = await call("/api/billing/checkout", { method: "POST", body: { interval: "year" } }); ok(r.status === 200 && r.data.url.includes("kind=pro_year"), "yearly pro checkout url");
console.log("\nAll checks passed.");
