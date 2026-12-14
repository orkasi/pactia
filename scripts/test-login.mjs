const B = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
function client() {
  const jar = {};
  const j = async (path, opts = {}) => {
    const r = await fetch(B + path, { method: opts.method || (opts.body ? "POST" : "GET"), redirect: "manual",
      headers: { "content-type": "application/json", cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") },
      body: opts.body ? JSON.stringify(opts.body) : undefined });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); const v = kv.slice(i + 1); if (v) jar[kv.slice(0, i)] = v; else delete jar[kv.slice(0, i)]; }
    const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
    return { s: r.status, d, loc: r.headers.get("location") };
  };
  j.jar = jar;
  return j;
}
const day = (o) => new Date(Date.now() + o * 864e5).toISOString().slice(0, 10);
const local = (u) => u.replace(/^https?:\/\/[^/]+/, "");
const addDeal = (j, name) => j("/api/deals", { body: { brand: { name }, title: "Video", usage_type: "organic", platforms: [], start_date: day(0), usage_days: 30 } });

const page = await client()("/login");
ok(page.s === 200 && page.d.includes("Log in to Pactia") && page.d.includes("Send me a link"), "login page loads");
ok(!/no password/i.test(page.d), "login page has no 'no password' line");
for (const v of ["d", "m"]) {
  const l = await client()(`/?v=${v}`);
  ok(l.d.includes('href="/login"'), `landing (${v === "d" ? "desktop" : "phone"}) links to the login page`);
}

const a = client(); await a("/api/me"); await addDeal(a, "Glow Labs");
const before = a.jar.pactia_sid;
const link = (await a("/api/auth/magic", { body: { email: "Login.Test@Example.com" } })).d.dev_link;
ok(!!link, "email link made");
const v = await a(local(link));
ok(v.s === 307 && v.loc.includes("signed_in=1"), "email link signs in");
ok(a.jar.pactia_sid && a.jar.pactia_sid !== before, "signing in gives a new session cookie");
let me = (await a("/api/me")).d;
ok(me.email === "login.test@example.com", "signed in as the email, lower case");
ok((await a("/api/deals")).d.deals.length === 1, "deal made before signing in is kept");
ok((await a(local(link))).loc.includes("link=expired"), "email link works once");

const c = client(); await c("/api/me"); await addDeal(c, "Nomad Coffee"); await c("/api/sample", { method: "POST" });
await c(local((await c("/api/auth/magic", { body: { email: "fresh@example.com" } })).d.dev_link));
const cd = (await c("/api/deals")).d.deals;
ok(cd.length === 1 && !cd[0].sample, "signing in keeps real deals and leaves sample deals behind");

const b = client(); await b("/api/me"); await addDeal(b, "Kite Audio");
const link2 = (await b("/api/auth/magic", { body: { email: "login.test@example.com" } })).d.dev_link;
await b(local(link2));
ok((await b("/api/deals")).d.deals.length === 2, "second device sees both deals");
ok((await b("/api/me")).d.id === me.id, "same account on both devices");

await b("/api/auth/logout", { method: "POST" });
const after = (await b("/api/me")).d;
ok(!after.email && after.id !== me.id, "log out leaves a fresh, empty visitor");
ok((await b("/api/deals")).d.deals.length === 0, "logged-out visitor sees no deals");

const asker = client(), victim = client();
await victim("/api/me"); await addDeal(victim, "Pine Studio");
const foreign = (await asker("/api/auth/magic", { body: { email: "asker@example.com" } })).d.dev_link;
await victim(local(foreign));
ok((await victim("/api/me")).d.email === "asker@example.com", "a link opened in another browser still signs in");
ok((await victim("/api/deals")).d.deals.length === 0, "a link opened in another browser doesn't take that browser's deals");

const spam = client();
const sends = [];
for (let i = 0; i < 4; i++) sends.push((await spam("/api/auth/magic", { body: { email: "limit@example.com" } })).d.dev_link);
ok(sends.slice(0, 3).every(Boolean) && !sends[3], "only 3 links per address in 15 minutes");

const bad = await client()("/api/auth/magic", { body: { email: "not-an-email" } });
ok(bad.s === 400, "bad email rejected");

const g = client(); await g("/api/me");
const start = await g("/api/auth/google");
const googleOn = start.loc?.startsWith("https://accounts.google.com/");
if (!googleOn) {
  ok(start.s === 307 && local(start.loc) === "/login", "Google off: the start link goes back to the login page");
  ok(!page.d.includes("Continue with Google"), "Google off: no Google button");
} else {
  const p = await client()("/login");
  ok(p.d.includes("Continue with Google"), "Google on: button shown");
  const u = new URL(start.loc);
  ok(u.searchParams.get("redirect_uri") === `${B}/api/auth/google/callback` && u.searchParams.get("scope") === "openid email profile", "Google on: sends to Google with the right return address");
  ok(!!g.jar.pactia_oauth_state && u.searchParams.get("state") === g.jar.pactia_oauth_state, "Google on: state saved in a cookie");
  const wrong = await g(`/api/auth/google/callback?code=x&state=wrong`);
  ok(local(wrong.loc) === "/login?error=google" && !(await g("/api/me")).d.email, "Google on: wrong state refused, not signed in");
  const none = await client()(`/api/auth/google/callback?code=x&state=${u.searchParams.get("state")}`);
  ok(local(none.loc) === "/login?error=google", "Google on: state from another browser refused");
  const e = await client()("/login?error=google");
  ok(e.d.includes("Google sign-in didn&#x27;t work") || e.d.includes("Google sign-in didn't work"), "Google on: error shown on the login page");
}
const ap = client(); await ap("/api/me");
const as = await ap("/api/auth/apple");
if (!as.loc?.startsWith("https://appleid.apple.com/")) {
  ok(local(as.loc) === "/login" && !page.d.includes("Continue with Apple"), "Apple off: no Apple button, start link goes back to the login page");
} else {
  ok((await client()("/login")).d.includes("Continue with Apple"), "Apple on: button shown");
  const u = new URL(as.loc);
  ok(u.searchParams.get("response_mode") === "form_post" && u.searchParams.get("redirect_uri") === `${B}/api/auth/apple/callback`, "Apple on: sends to Apple with the right return address");
  const st = u.searchParams.get("state");
  const post = await fetch(B + "/api/auth/apple/callback", { method: "POST", redirect: "manual", headers: { origin: "https://appleid.apple.com", "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: "c1", state: st, user: JSON.stringify({ name: { firstName: "Ana", lastName: "Lee" } }) }) });
  const to = new URL(post.headers.get("location"));
  ok(post.status === 303 && to.pathname === "/api/auth/apple/finish" && to.searchParams.get("state") === st && to.searchParams.get("name") === "Ana Lee", "Apple on: post from Apple's site passed on with the name");
  const wrong = await ap(`/api/auth/apple/finish?code=c1&state=wrong`);
  ok(local(wrong.loc) === "/login?error=apple" && !(await ap("/api/me")).d.email, "Apple on: wrong state refused, not signed in");
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
