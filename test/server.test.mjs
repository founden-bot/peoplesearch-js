import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { createRequire } from "node:module";
import { createPeopleSearchHandler, syncRemovals, toNodeHandler } from "../server.mjs";

const cjs = createRequire(import.meta.url)("../server.cjs");
const post = (body, headers = {}) => new Request("https://product.test/api/people-search", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });

/** An API that answers from a table and keeps what it was asked. */
function api(answers) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url);
    calls.push({ path: u.pathname, search: u.search, body: init.body ? JSON.parse(init.body) : null, auth: init.headers.Authorization });
    const a = answers[u.pathname];
    const { status = 200, credits, ...body } = typeof a === "function" ? a(calls.length, u) : a;
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...(credits === undefined ? {} : { "x-peoplesearch-credits": String(credits) }) } });
  };
  return { calls, fetchImpl };
}
const signedIn = () => ({ customerId: "cust_1" });

test("refuses to be built without authorize, and spends nothing on a caller it refuses", async () => {
  assert.throws(() => createPeopleSearchHandler({ apiKey: "k" }), /authorize/);
  const { calls, fetchImpl } = api({});
  for (const authorize of [() => null, () => undefined, () => false, () => { throw new Error("no session"); }]) {
    const res = await createPeopleSearchHandler({ apiKey: "k", authorize, fetch: fetchImpl, onError: () => {} })(post({ action: "search", query: "cto" }));
    assert.equal(res.status, 401);
  }
  assert.equal(calls.length, 0);
});

test("a search returns previews and nothing of our account or brand", async () => {
  const { calls, fetchImpl } = api({ "/api/v1/search": { ok: true, total: 7, balance: 42, topUp: { message: "Buy at peoplesearch.im" }, token: "next", relaxed: ["industry"], results: [{ key: "k1", token: "t1", maskedName: "Jane D.", title: "CTO", industry: null, companySize: 10, location: "Berlin", emailChance: "fair" }] } });
  const res = await createPeopleSearchHandler({ apiKey: "secret-key", authorize: signedIn, fetch: fetchImpl })(post({ action: "search", query: " cto in berlin ", limit: 500 }));
  const raw = await res.text();
  assert.equal(res.status, 200);
  assert.doesNotMatch(raw, /peoplesearch|balance|topUp|secret-key/i);
  assert.deepEqual(JSON.parse(raw), { ok: true, total: 7, next: "next", widened: ["industry"], people: [{ key: "k1", token: "t1", name: "Jane D.", title: "CTO", industry: null, companySize: 10, location: "Berlin", emailChance: "fair" }] });
  assert.equal(calls[0].body.limit, 10);
  assert.equal(calls[0].body.query, "cto in berlin");
  assert.equal(calls[0].auth, "Bearer secret-key");
});

test("opening a person meters what the API says it kept, against the customer", async () => {
  const usage = [];
  const { fetchImpl } = api({ "/api/v1/reveal": { ok: true, id: "p1", credits: 2, balance: 40, profile: { name: "Jane Doe", title: "CTO", company: "Acme", linkedinUrl: "https://www.linkedin.com/in/jane", email: "jane@acme.test", emailStatus: "found", key: "internal" } } });
  const res = await createPeopleSearchHandler({ apiKey: "k", authorize: signedIn, fetch: fetchImpl, onUsage: (u) => { usage.push(u); } })(post({ action: "reveal", token: "t1" }));
  const body = await res.json();
  assert.equal(body.person.email, "jane@acme.test");
  assert.equal(body.person.id, "p1");
  assert.equal("key" in body.person, false);
  assert.deepEqual(usage, [{ customerId: "cust_1", action: "reveal", credits: 2, personId: "p1" }]);
});

test("an address that is not confirmed as theirs is never shown as their email", async () => {
  const { fetchImpl } = api({ "/api/v1/reveal": { ok: true, id: "p1", credits: 1, profile: { name: "Jane Doe", email: "admin@acme.test", emailStatus: "unconfirmed" } } });
  const body = await (await createPeopleSearchHandler({ apiKey: "k", authorize: signedIn, fetch: fetchImpl })(post({ action: "reveal", token: "t" }))).json();
  assert.equal(body.person.email, null);
  assert.equal(body.person.emailStatus, "not_found");
});

test("a customer out of their own allowance is refused before anything is spent", async () => {
  const { calls, fetchImpl } = api({});
  const h = createPeopleSearchHandler({ apiKey: "k", authorize: () => ({ customerId: 1, credits: 1 }), fetch: fetchImpl });
  assert.equal((await h(post({ action: "reveal", token: "t" }))).status, 402);
  assert.equal(calls.length, 0);
});

test("a search past the free ones is paid only when you said so, reported, and never for a customer with nothing left", async () => {
  const usage = [];
  for (const make of [createPeopleSearchHandler, cjs.createPeopleSearchHandler]) {
    const { calls, fetchImpl } = api({ "/api/v1/search": { ok: true, total: 3, results: [], credits: 1, charged: 1 } });
    const h = (extra, caller = signedIn) => make({ apiKey: "k", authorize: caller, fetch: fetchImpl, onUsage: (u) => { usage.push(u); }, ...extra });
    await h({ payPastFree: true })(post({ action: "search", query: "cfo" }));
    await h({})(post({ action: "search", query: "cfo" }));
    await h({ payPastFree: true }, () => ({ customerId: 1, credits: 0 }))(post({ action: "search", query: "cfo" }));
    await h({ payPastFree: true })(post({ action: "search", query: "cfo", payPastFree: false }));
    // Whether a search may cost something is the product's choice, never its user's.
    await h({})(post({ action: "search", query: "cfo", payPastFree: true }));
    assert.deepEqual(calls.map((c) => c.body.payPastFree), [true, undefined, undefined, true, undefined]);
  }
  assert.deepEqual(usage[0], { customerId: "cust_1", action: "search", credits: 1, personId: null });
});

test("an email already paid for is answered with nothing left, a new lookup is not, and Express's own request reaches authorize", async () => {
  for (const [make, wrap] of [[createPeopleSearchHandler, toNodeHandler], [cjs.createPeopleSearchHandler, cjs.toNodeHandler]]) {
    let state = "found";
    const { calls, fetchImpl } = api({ "/api/v1/email": () => (state === "found" ? { ok: true, emailStatus: "found", email: "j@acme.test", credits: 1 } : { ok: true, emailStatus: state, email: null, credits: 0 }) });
    const usage = []; const seen = [];
    const h = (credits) => make({ apiKey: "k", fetch: fetchImpl, onUsage: (u) => { usage.push(u); }, authorize: (_r, c) => { seen.push(c); return { customerId: c.req?.user ?? "c", credits }; } });
    const ask = () => post({ action: "email", id: "p1" });
    assert.equal((await (await h(0)(ask())).json()).email, "j@acme.test");
    state = "searching";
    assert.equal((await (await h(0)(ask())).json()).emailStatus, "searching");
    state = "idle";
    assert.equal((await h(0)(ask())).status, 402);
    await h(3)(ask());
    assert.deepEqual(calls.map((c) => c.body), [{ id: "p1", onlyIfStarted: true, reference: "c" }, { id: "p1", onlyIfStarted: true, reference: "c" }, { id: "p1", onlyIfStarted: true, reference: "c" }, { id: "p1", reference: "c" }]);
    assert.deepEqual(usage, [{ customerId: "c", action: "email", credits: 1, personId: "p1" }]);
    assert.equal(seen[0].personId, "p1");
    // Next.js passes its own second argument.
    await h(3)(ask(), { params: Promise.resolve({}) });
    assert.equal(seen.at(-1).req, undefined);
    const out = {}; const req = { body: { action: "email", id: "p1" }, headers: { host: "x.test" }, url: "/p", user: "cust_9" };
    await wrap(h(3))(req, { setHeader() {}, end(t) { out.text = t; } });
    assert.equal(seen.at(-1).req.user, "cust_9");
  }
});

test("your own empty balance is your news, not your customer's", async () => {
  const errors = [];
  const { fetchImpl } = api({ "/api/v1/reveal": { ok: false, status: 402, error: "insufficient", topUp: { buyUrl: "https://peoplesearch.im/buy/x" } } });
  const res = await createPeopleSearchHandler({ apiKey: "k", authorize: signedIn, fetch: fetchImpl, onError: (e, c) => { errors.push([e.message, c]); } })(post({ action: "reveal", token: "t" }));
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /peoplesearch\.im|credit/i);
  assert.match(errors[0][0], /peoplesearch\.im\/buy/);
  assert.deepEqual(errors[0][1], { action: "reveal", customerId: "cust_1" });
});

test("a removed person, an old token, a bad body and an unknown action each say what they are", async () => {
  const gone = api({ "/api/v1/reveal": { ok: false, status: 410, error: "profile_removed" } });
  const old = api({ "/api/v1/reveal": { ok: false, status: 400, error: "bad_token" } });
  const h = (f) => createPeopleSearchHandler({ apiKey: "k", authorize: signedIn, fetch: f.fetchImpl, messages: { removed: "Weg." } });
  const res = await h(gone)(post({ action: "reveal", token: "t" }));
  assert.equal(res.status, 410);
  assert.equal((await res.json()).message, "Weg.");
  assert.equal((await (await h(old)(post({ action: "reveal", token: "t" }))).json()).error, "expired");
  for (const bad of ["{", "[]", "null", { action: "credits" }, { action: "reveal" }, "x".repeat(30_000)]) assert.equal((await h(gone)(post(bad))).status, 400);
  assert.equal((await (await h(gone)(post({ action: "search", query: "  " }))).json()).error, "empty_query");
});

test("without a key: sample people outside production, an error in production", async () => {
  const before = { key: process.env.PEOPLESEARCH_API_KEY, env: process.env.NODE_ENV };
  delete process.env.PEOPLESEARCH_API_KEY;
  try {
    process.env.NODE_ENV = "development";
    const h = createPeopleSearchHandler({ authorize: signedIn });
    const found = await (await h(post({ action: "search", query: "recruiting manager in lisbon" }))).json();
    assert.equal(found.sample, true);
    assert.equal(found.people[0].title, "Recruiting Manager");
    const opened = await (await h(post({ action: "reveal", token: found.people[0].token }))).json();
    assert.match(opened.person.email, /\.example$/);
    process.env.NODE_ENV = "production";
    const errors = [];
    const live = await createPeopleSearchHandler({ authorize: signedIn, onError: (e) => { errors.push(e.message); } })(post({ action: "search", query: "cto" }));
    assert.equal(live.status, 503);
    assert.match(errors[0], /PEOPLESEARCH_API_KEY/);
  } finally {
    if (before.key !== undefined) process.env.PEOPLESEARCH_API_KEY = before.key;
    if (before.env === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before.env;
  }
});

test("runs under plain Node, with and without a body parser, from CommonJS too", async () => {
  const handler = cjs.createPeopleSearchHandler({ sample: true, authorize: (r) => (r.headers.get("x-user") ? signedIn() : null) });
  for (const parsed of [false, true]) {
    const server = http.createServer(async (req, res) => {
      if (parsed) {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        req.body = JSON.parse(Buffer.concat(chunks).toString());
      }
      await (parsed ? cjs.toNodeHandler : toNodeHandler)(handler)(req, res);
    });
    await new Promise((done) => server.listen(0, done));
    const url = `http://localhost:${server.address().port}/api/people-search`;
    const ask = (headers) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ action: "search", query: "sales in münchen" }) });
    assert.equal((await ask({})).status, 401);
    const ok = await ask({ "x-user": "1" });
    assert.equal(ok.status, 200);
    assert.ok((await ok.json()).people.length);
    server.close();
  }
});

test("syncRemovals reads every page once and never takes a failure for nobody", async () => {
  const pages = [
    { ok: true, removed: [{ id: "a", match: "person", removedAt: "2026-12-01T00:00:00Z" }, { id: "b", match: "person", removedAt: "2026-12-02T00:00:00Z" }], more: true, checkedAt: "2026-12-23T00:00:00Z" },
    { ok: true, removed: [{ id: "b", match: "person", removedAt: "2026-12-02T00:00:00Z" }, { id: "c", match: "same_name", removedAt: "2026-12-03T00:00:00Z" }], more: false, checkedAt: "2026-12-23T00:00:09Z" },
  ];
  const { calls, fetchImpl } = api({ "/api/v1/removals": (n) => pages[n - 1] });
  const got = [];
  const run = await syncRemovals({ apiKey: "k", since: "2026-11-30", fetch: fetchImpl, onRemoved: (r) => { got.push(...r.map((x) => x.id)); } });
  assert.deepEqual(got, ["a", "b", "c"]);
  assert.deepEqual(run, { removed: 3, checkedAt: "2026-12-23T00:00:00Z" });
  assert.match(calls[1].search, /2026-12-02/);
  const down = api({ "/api/v1/removals": { ok: false, status: 503, error: "unavailable" } });
  await assert.rejects(syncRemovals({ apiKey: "k", fetch: down.fetchImpl, onRemoved: () => {} }));
});

test("usage lists what your credits went to, and an email your account could not pay for is told to you", async () => {
  const { PeopleSearchClient } = await import("../index.mjs");
  const { calls, fetchImpl } = api({
    "/api/v1/usage": { ok: true, usage: [{ entry: "e", at: "2026-12-29T14:03:11Z", credits: 1, what: "person", id: "p", lookup: null }], next: "more", checkedAt: "2026-12-30T00:00:00Z" },
    "/api/v1/reveal": { ok: true, id: "p1", emailUnpaid: true, profile: { name: "Jo Lee", emailStatus: "idle" }, credits: 1 },
  });
  const page = await new PeopleSearchClient({ apiKey: "k", fetch: fetchImpl }).usage({ since: "2026-12-29T00:00:00Z", page: "n1" });
  assert.equal(page.usage[0].credits, 1);
  assert.match(calls[0].search, /since=2026-12-29.*page=n1|page=n1.*since=2026-12-29/);
  const told = [];
  const h = createPeopleSearchHandler({ apiKey: "k", fetch: fetchImpl, authorize: () => ({ customerId: "acme" }), onError: (e) => { told.push(e.message); } });
  const r = await h(new Request("https://app.test/x", { method: "POST", body: JSON.stringify({ action: "reveal", token: "t" }) }));
  assert.equal((await r.json()).person.emailStatus, "idle");
  assert.match(told.join(), /no credit left/);
  assert.equal(calls.at(-1).body.reference, "acme", "your customer's id goes along and comes back in usage()");
});
