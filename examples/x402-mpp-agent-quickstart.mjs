/**
 * Autonomous HTTP 402 Pay-Per-Call Quickstart (x402 on Base USDC + Stripe MPP on Tempo USDC.e)
 * Zero sign-up, zero API key, zero subscription.
 *
 * Step 1: Run this script directly with Node 20+ to inspect live discovery & HTTP 402 challenges:
 *   node x402-mpp-agent-quickstart.mjs
 *
 * Step 2: To settle live calls automatically, wrap fetch with @x402/fetch (Base USDC) or
 *         mppx (Tempo USDC.e, gasless):
 *   npm install @x402/fetch viem
 *   # or: npm install mppx
 */

const BASE = "https://peoplesearch.im";

async function inspectDiscovery() {
  const res = await fetch(`${BASE}/.well-known/x402`);
  const doc = await res.json();
  console.log("x402 discovery endpoints:", doc.endpoints?.length ?? 0);
  for (const ep of doc.endpoints || []) {
    console.log(`  - ${ep.method || "POST"} ${ep.url || ep.path} ($${ep.priceUsd || ep.price || ""})`);
  }
}

async function inspect402Challenge(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  console.log(`\nPOST ${path} -> HTTP ${res.status}`);
  console.log("  WWW-Authenticate (MPP):", (res.headers.get("www-authenticate") || "").slice(0, 120));
  console.log("  PAYMENT-REQUIRED (x402):", (res.headers.get("payment-required") || "").slice(0, 120));
}

await inspectDiscovery();
await inspect402Challenge("/api/pay/company-intel", { domain: "stripe.com" });
await inspect402Challenge("/api/pay/people-search", { query: "VP of Engineering at fintech startups in London", count: 5 });
