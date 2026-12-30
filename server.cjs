/**
 * peoplesearch/server: people search inside your own product.
 *
 * createPeopleSearchHandler() answers the people search your users see (the `people-search` shadcn block, or any
 * interface of yours). It runs on YOUR server, so your API key never reaches a browser, and it asks your own
 * `authorize` who is calling before anything is spent. What comes back carries no trace of us: no balance, no brand, no
 * link to buy credits.
 *
 *   import { createPeopleSearchHandler } from "peoplesearch/server";
 *
 *   export const POST = createPeopleSearchHandler({
 *     apiKey: process.env.PEOPLESEARCH_API_KEY,
 *     authorize: async (request) => {
 *       const user = await currentUser(request);            // your own sign-in
 *       return user ? { customerId: user.companyId } : null; // null = refused, nothing spent
 *     },
 *     onUsage: async ({ customerId, credits }) => { await meter(customerId, credits); },
 *     payPastFree: true, // searching goes on for 1 credit a search once your free searches are used
 *   });
 *
 * It takes a standard Request and returns a standard Response: Next.js, Remix, SvelteKit, Hono, Bun, Deno and Workers
 * use it as it is. For Express, Fastify or plain Node, wrap it with toNodeHandler().
 *
 * With no apiKey outside production it answers with invented sample people (marked `sample: true`), so the search can be
 * built and seen before there is a key. In production a missing key is an error, never sample people.
 */

const { PeopleSearchClient, PeopleSearchError } = require("./index.cjs");

const MAX_BODY = 20_000;

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** What your user reads for each failure. Yours to change through `messages`. */
const DEFAULT_MESSAGES = {
  unauthorized: "Sign in to search for people.",
  out_of_credits: "You have no lookups left.",
  bad_request: "That request could not be read.",
  empty_query: "Say who you are looking for: a role, a company or a place.",
  expired: "This result is out of date. Run the search again.",
  removed: "This person asked not to be listed.",
  unavailable: "People search is not available right now. Try again shortly.",
};

const HTTP = { unauthorized: 401, out_of_credits: 402, bad_request: 400, empty_query: 400, expired: 400, removed: 410, unavailable: 503 };

/** Our API's error as your user should meet it. Anything about your own account (no credits left on it, a wrong key, an
 *  hourly limit) is "unavailable" to them and goes to `onError` for you. */
function failureOf(error) {
  const code = error instanceof PeopleSearchError && error.payload ? error.payload.error : null;
  if (code === "empty_query") return "empty_query";
  if (code === "bad_token" || code === "bad_page" || code === "unknown_id") return "expired";
  if (code === "profile_removed") return "removed";
  return "unavailable";
}

function personOf(p, id) {
  return {
    id,
    name: p.name ?? null,
    firstName: p.firstName ?? null,
    lastName: p.lastName ?? null,
    title: p.title ?? null,
    company: p.company ?? null,
    companyWebsite: p.companyWebsite ?? null,
    companyIndustry: p.companyIndustry ?? null,
    companySize: p.companySize ?? null,
    location: p.location ?? null,
    linkedinUrl: p.linkedinUrl ?? null,
    about: p.about ?? null,
    email: p.emailStatus === "found" ? (p.email ?? null) : null,
    emailStatus: ["found", "searching", "idle"].includes(p.emailStatus) ? p.emailStatus : "not_found",
  };
}

function createPeopleSearchHandler(options) {
  const opts = options || {};
  if (typeof opts.authorize !== "function") {
    throw new Error("createPeopleSearchHandler needs `authorize`: without it anybody who finds this route could spend your credits.");
  }
  const messages = { ...DEFAULT_MESSAGES, ...(opts.messages || {}) };
  const env = typeof process !== "undefined" && process.env ? process.env : {};
  const apiKey = String(opts.apiKey ?? env.PEOPLESEARCH_API_KEY ?? "").trim();
  const sample = opts.sample === true || (!apiKey && env.NODE_ENV !== "production");
  const pageSize = Math.min(25, Math.max(1, Math.floor(opts.pageSize ?? 10)));
  const withEmail = opts.withEmail !== false;
  const payPastFree = opts.payPastFree === true;

  /** A client for one call that adds up the credits the answers say they kept. */
  const makeClient = () => {
    const state = { credits: 0 };
    const base = opts.fetch ?? globalThis.fetch;
    const client = new PeopleSearchClient({
      apiKey,
      baseUrl: opts.baseUrl,
      timeoutMs: opts.timeoutMs,
      fetch: async (...args) => {
        const res = await base(...args);
        const kept = Number(res.headers.get("x-peoplesearch-credits"));
        if (Number.isFinite(kept)) state.credits += kept;
        return res;
      },
    });
    return { client, state };
  };

  const fail = (code, message) => json(HTTP[code], { ok: false, error: code, message: message || messages[code] });
  const report = async (error, context) => {
    if (typeof opts.onError === "function") await opts.onError(error, context);
    else if (typeof console !== "undefined") console.error(`[people search] ${context.action}: ${error?.message || error}`);
  };

  // `node` is Express's own request when toNodeHandler wraps this; a framework's own second argument has no `req`.
  return async function peopleSearchHandler(request, node) {
    let body;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY) return fail("bad_request");
      body = JSON.parse(raw || "{}");
    } catch {
      return fail("bad_request");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("bad_request");
    const action = body.action;
    if (action !== "search" && action !== "reveal" && action !== "email") return fail("bad_request");

    // Who is asking, by your own sign-in. A throw is a refusal too.
    let caller = null;
    try {
      caller = await opts.authorize(request, { action, personId: action === "email" ? text(body.id, 100) || null : null, req: node?.req });
    } catch (error) {
      await report(error, { action, customerId: null });
      return fail("unauthorized");
    }
    if (!caller) return fail("unauthorized");
    const customerId = caller === true ? null : (caller.customerId ?? null);
    const allowance = caller === true ? undefined : caller.credits;
    const email = body.withEmail === undefined ? withEmail : body.withEmail === true;
    // An allowance you give is checked at the most the call can cost, before anything is spent.
    const most = action === "reveal" ? (email ? 2 : 1) : 0;
    if (typeof allowance === "number" && allowance < most) return fail("out_of_credits");
    // An email already on its way was paid for when the person was opened: with nothing left it is still answered, and
    // only a new lookup is refused.
    const spent = action === "email" && typeof allowance === "number" && allowance < 1;

    if (sample) return sampleAnswer(action, body, { email, pageSize, fail });
    if (!apiKey) {
      await report(new Error("PEOPLESEARCH_API_KEY is not set."), { action, customerId });
      return fail("unavailable");
    }

    const { client, state } = makeClient();
    // Your customer's id goes with the call and comes back in client.usage(), so a bill can be made from that list alone.
    const reference = customerId === null || customerId === undefined || String(customerId).length > 100 ? undefined : String(customerId);
    let answer;
    let person = null;
    try {
      if (action === "search") {
        const query = text(body.query, 500);
        const filters = body.filters && typeof body.filters === "object" && !Array.isArray(body.filters) ? body.filters : undefined;
        if (!query && !filters) return fail("empty_query");
        const asked = Number(body.limit);
        const res = await client.searchPeople(query || undefined, {
          filters,
          limit: Number.isInteger(asked) && asked > 0 ? Math.min(asked, pageSize) : pageSize,
          page: text(body.page, 4000) || undefined,
          // A free search is never charged. A customer with nothing left of the allowance you gave stays on the free ones.
          payPastFree: payPastFree && !(typeof allowance === "number" && allowance < 1) ? true : undefined,
          reference,
        });
        answer = {
          ok: true,
          total: res.total ?? 0,
          people: (res.results || []).map((r) => ({
            key: r.key, token: r.token, name: r.maskedName ?? null, title: r.title ?? null, industry: r.industry ?? null,
            companySize: r.companySize ?? null, location: r.location ?? null, emailChance: r.emailChance ?? null,
          })),
          next: res.token ?? null,
          // Filters nobody matched that were left out, so your user can be told the search was widened.
          widened: Array.isArray(res.relaxed) ? res.relaxed : [],
        };
      } else if (action === "reveal") {
        const token = text(body.token, 8000);
        if (!token) return fail("bad_request");
        const res = await client.revealProfile(token, { withEmail: email, reference });
        person = personOf(res.profile || {}, res.id ?? null);
        answer = { ok: true, person };
        // Your user sees no email and cannot know why: this is about your own account, so you are told.
        if (res.emailUnpaid) await report(new Error("Your PeopleSearch.im account had no credit left for this person's work email."), { action, customerId });
      } else {
        const id = text(body.id, 100);
        if (!id) return fail("bad_request");
        const res = await client.getWorkEmail(id, { onlyIfStarted: spent, reference });
        if (spent && res.emailStatus === "idle") return fail("out_of_credits");
        answer = { ok: true, id, email: res.emailStatus === "found" ? (res.email ?? null) : null, emailStatus: ["found", "searching"].includes(res.emailStatus) ? res.emailStatus : "not_found" };
      }
    } catch (error) {
      const code = failureOf(error);
      if (code === "unavailable") await report(error, { action, customerId });
      return fail(code);
    }
    if (state.credits > 0 && typeof opts.onUsage === "function") {
      // The person was delivered and paid for: a meter that fails is yours to hear about, not a reason to lose them.
      try {
        await opts.onUsage({ customerId, action, credits: state.credits, personId: person ? person.id : text(body.id, 100) || null });
      } catch (error) {
        await report(error, { action, customerId });
      }
    }
    return json(200, answer);
  };
}

/**
 * The same handler for Express, Fastify or plain Node: `app.post("/api/people-search", toNodeHandler(handler))`.
 * Works with a body parser in front of it (req.body) and without one.
 */
function toNodeHandler(handler) {
  return async function nodePeopleSearchHandler(req, res) {
    const raw = res.raw ?? res; // Fastify's reply wraps the response
    const source = req.raw ?? req;
    let payload = req.body;
    if (payload === undefined) {
      const chunks = [];
      let size = 0;
      for await (const chunk of source) {
        size += chunk.length;
        if (size > MAX_BODY) break;
        chunks.push(typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk);
      }
      payload = chunks.map((c) => new TextDecoder().decode(c, { stream: true })).join("");
    }
    const headers = new Headers();
    for (const [name, value] of Object.entries(source.headers || {})) {
      if (value !== undefined && name !== "content-length") headers.set(name, Array.isArray(value) ? value.join(", ") : String(value));
    }
    const request = new Request(`http://${source.headers?.host || "localhost"}${source.url || "/"}`, {
      method: "POST",
      headers,
      body: typeof payload === "string" ? payload : JSON.stringify(payload ?? {}),
    });
    const answer = await handler(request, { req });
    raw.statusCode = answer.status;
    answer.headers.forEach((value, name) => raw.setHeader(name, value));
    raw.end(await answer.text());
  };
}

/**
 * People who asked out of our data, taken out of your product too. Run it once a day with the moment the last run
 * returned: `onRemoved` gets the ids of people you unlocked (the `id` each reveal gave you) and deletes or hides them.
 * Returns the moment to keep for the next run. It throws when the list could not be read, so a run that failed is
 * never taken for "nobody was removed".
 */
async function syncRemovals({ apiKey, since, onRemoved, baseUrl, fetch: fetchImpl } = {}) {
  if (typeof onRemoved !== "function") throw new Error("syncRemovals needs `onRemoved`.");
  const client = new PeopleSearchClient({ apiKey, baseUrl, fetch: fetchImpl });
  let from = since ? new Date(since).toISOString() : undefined;
  let next = null;
  let count = 0;
  const seen = new Set();
  for (;;) {
    const page = await client.removals({ since: from, limit: 1000 });
    next = next ?? page.checkedAt;
    const fresh = page.removed.filter((r) => !seen.has(r.id));
    fresh.forEach((r) => seen.add(r.id));
    if (fresh.length) await onRemoved(fresh);
    count += fresh.length;
    if (!page.more) break;
    if (!fresh.length) throw new Error("The removals list did not move on: run it again.");
    from = page.removed[page.removed.length - 1].removedAt;
  }
  return { removed: count, checkedAt: next };
}

// ---- Sample people: invented, for building the search before there is a key ----

const SAMPLE = [
  ["Ada", "Winterbourne", "Head of Talent Acquisition", "Northfield Robotics", "northfield.example", "Robotics", 420, "Rotterdam, Netherlands"],
  ["Milo", "Okonjo", "VP of Sales", "Harbor & Pine", "harborpine.example", "Software Development", 180, "Austin, Texas, United States"],
  ["Ines", "Valdemar", "Recruiting Manager", "Clearwater Clinics", "clearwater.example", "Hospitals and Health Care", 2300, "Lisbon, Portugal"],
  ["Jonah", "Achterberg", "Senior Backend Engineer", "Tallow Labs", "tallow.example", "Software Development", 64, "Berlin, Germany"],
  ["Priscilla", "Oduya", "Chief Marketing Officer", "Fernway Foods", "fernway.example", "Food and Beverage Services", 950, "Manchester, United Kingdom"],
  ["Theo", "Lindqvist", "Operations Director", "Granite Freight", "granitefreight.example", "Transportation, Logistics", 1200, "Gothenburg, Sweden"],
  ["Noor", "Castellan", "Product Designer", "Paperlight", "paperlight.example", "Design Services", 35, "Toronto, Ontario, Canada"],
  ["Felix", "Marchetti", "Account Executive", "Bluehour Energy", "bluehour.example", "Renewable Energy", 510, "Denver, Colorado, United States"],
].map(([firstName, lastName, title, company, domain, industry, size, location], i) => ({ i, firstName, lastName, title, company, domain, industry, size, location }));

const mask = (p) => `${p.firstName} ${p.lastName[0]}.`;

function sampleAnswer(action, body, { email, pageSize, fail }) {
  if (action === "search") {
    const query = text(body.query, 500).toLowerCase();
    if (!query && !body.filters) return fail("empty_query");
    const words = query.split(/[^a-z]+/).filter((w) => w.length > 2);
    const score = (p) => words.filter((w) => `${p.title} ${p.industry} ${p.location} ${p.company}`.toLowerCase().includes(w)).length;
    const people = [...SAMPLE].sort((a, b) => score(b) - score(a) || a.i - b.i).slice(0, pageSize);
    return json(200, {
      ok: true, sample: true, total: SAMPLE.length, next: null, widened: [],
      people: people.map((p) => ({ key: `sample-${p.i}`, token: `sample-${p.i}`, name: mask(p), title: p.title, industry: p.industry, companySize: p.size, location: p.location, emailChance: "good" })),
    });
  }
  const p = SAMPLE[Number(String(body.token ?? body.id ?? "").replace("sample-", ""))];
  if (!p) return fail("expired");
  const address = `${p.firstName}.${p.lastName}@${p.domain}`.toLowerCase();
  if (action === "email") return json(200, { ok: true, sample: true, id: `sample-${p.i}`, email: address, emailStatus: "found" });
  return json(200, {
    ok: true, sample: true,
    person: {
      id: `sample-${p.i}`, name: `${p.firstName} ${p.lastName}`, firstName: p.firstName, lastName: p.lastName, title: p.title, company: p.company,
      companyWebsite: `https://${p.domain}`, companyIndustry: p.industry, companySize: p.size, location: p.location, linkedinUrl: null, about: null,
      email: email ? address : null, emailStatus: email ? "found" : "idle",
    },
  });
}

module.exports = { createPeopleSearchHandler, toNodeHandler, syncRemovals, DEFAULT_MESSAGES };
