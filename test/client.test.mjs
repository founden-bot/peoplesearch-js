import test from "node:test";
import assert from "node:assert/strict";
import { PeopleSearchClient, OPENAI_TOOLS, PeopleSearchError } from "../index.mjs";

test("sends correct payload and Bearer auth for searchPeople, deliverPeople, and tools", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : null });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ ok: true, total: 42, results: [] }),
    };
  };

  const client = new PeopleSearchClient({ apiKey: "sk_sift_test_123", fetch: mockFetch });
  await client.searchPeople("Fintech CTOs in London", { limit: 5 });
  await client.deliverPeople("Fintech CTOs in London", { count: 10, withEmail: true });
  await client.findWorkEmail({ firstname: "Jane", lastname: "Doe", companyOrDomain: "stripe.com" });
  await client.verifyEmail("jane@stripe.com");
  await client.reverseEmailLookup("jane@stripe.com");

  assert.equal(calls.length, 5);
  assert.equal(calls[0].url, "https://peoplesearch.im/api/v1/search");
  assert.equal(calls[0].headers.Authorization, "Bearer sk_sift_test_123");
  assert.deepEqual(calls[0].body, { entity: "people", query: "Fintech CTOs in London", limit: 5 });

  assert.equal(calls[1].url, "https://peoplesearch.im/api/v1/deliver");
  assert.deepEqual(calls[1].body, { query: "Fintech CTOs in London", count: 10, withEmail: true });

  assert.equal(calls[2].url, "https://peoplesearch.im/api/v1/tools");
  assert.deepEqual(calls[2].body, {
    tool: "work-email-finder",
    input: { firstname: "Jane", lastname: "Doe", domainOrCompany: "stripe.com" },
  });

  assert.deepEqual(calls[3].body, { tool: "email-verifier", input: { email: "jane@stripe.com" } });
  assert.deepEqual(calls[4].body, { tool: "reverse-email-lookup", input: { email: "jane@stripe.com" } });
});

test("exposes the OpenAI function tool schemas and throws PeopleSearchError on 402", async () => {
  assert.ok(OPENAI_TOOLS.length >= 5);
  const client = new PeopleSearchClient({
    apiKey: "sk_sift_empty",
    fetch: async () => ({
      ok: false,
      status: 402,
      text: async () => JSON.stringify({ ok: false, error: "insufficient_credits" }),
    }),
  });
  await assert.rejects(() => client.deliverPeople("CTOs", { count: 5 }), (err) => {
    assert(err instanceof PeopleSearchError);
    assert.equal(err.statusCode, 402);
    return true;
  });
});
