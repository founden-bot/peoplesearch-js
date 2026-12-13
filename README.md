# peoplesearch

Official zero-dependency TypeScript/JavaScript SDK and CLI for [PeopleSearch.im](https://peoplesearch.im): plain-English B2B people and company search, live-verified work emails, email verification, LinkedIn enrichment, and OpenAI-compatible AI agent tool definitions.

- **Zero dependencies** (uses standard `fetch`; works on Node 18+, Edge, Bun, and Deno)
- **Full TypeScript definitions** included (`index.d.ts`), dual ESM + CommonJS
- **Pay-as-you-go credits** (from $5 for 100 credits, $50 Scale for 1,800 credits, $150 Agency for 5,600 credits, or rollover plans from $19/mo; misses refunded automatically)
- **Runnable MCP server** for Claude, Cursor, Windsurf, and Codex via `npx -y peoplesearch-mcp`

## Install

```bash
npm install peoplesearch
```

Get an API key (10 free starter credits, no card required): https://peoplesearch.im/developers

## Quick start (TypeScript / JavaScript)

```ts
import { PeopleSearchClient } from "peoplesearch";

const client = new PeopleSearchClient({
  apiKey: process.env.PEOPLESEARCH_API_KEY,
});

// 1. Free plain-English people search (returns total count + masked previews)
const preview = await client.searchPeople("VP of Sales at B2B SaaS companies in Austin", {
  limit: 5,
});

// 2. Unlock full profiles with live-verified work emails (misses refunded)
const delivered = await client.deliverPeople("VP of Sales at B2B SaaS companies in Austin", {
  count: 10,
  withEmail: true,
});

// 3. Find a verified work email by name and company domain
const email = await client.findWorkEmail({
  firstname: "Patrick",
  lastname: "Collison",
  companyOrDomain: "stripe.com",
});

// 4. Verify an email address in real time
const check = await client.verifyEmail("jane@example.com");
```

## CLI usage

```bash
# Free people search (works even without an API key, rate-limited)
npx peoplesearch search "Heads of Talent at fintech startups in London" --limit 5

# Find a verified work email (requires PEOPLESEARCH_API_KEY)
PEOPLESEARCH_API_KEY=sk_sift_... npx peoplesearch email Patrick Collison stripe.com
```

## AI Agents & MCP (1-command setup)

For Claude Desktop, Claude Code, Cursor, Windsurf, or Codex, run the official stdio/remote MCP server in one command:

```bash
npx -y peoplesearch-mcp
```

Or connect directly to the hosted remote MCP endpoint: `https://peoplesearch.im/api/mcp`

For OpenAI function calling, import `OPENAI_TOOLS` and dispatch with `client.runOpenAITool(name, args)`.

## License

MIT

## API Keys and Prepaid Stripe Credit Packs

1. Create a free account and generate an API key (`sk_sift_...`) at [peoplesearch.im/developers](https://peoplesearch.im/developers) (10 free credits included; preview search also works keyless).
2. Top up anytime with one-time prepaid Stripe credit packs at [peoplesearch.im/pricing](https://peoplesearch.im/pricing) (credits never expire, zero seat fees, no required subscription):

| Pack | Price (One-Time) | Credits | Cost / Credit | Typical Output |
| :--- | :--- | :--- | :--- | :--- |
| Trial | $5 | 100 | $0.050 | ~50 full profiles with verified work emails |
| Starter | $19 | 500 | $0.038 | ~250 full profiles with verified work emails |
| Scale | $50 | 1,800 | $0.028 | ~900 full profiles with verified work emails |
| Agency | $150 | 5,600 | $0.027 | ~2,800 full profiles with verified work emails |

Optional monthly rollover plans ($19/mo for 600 credits, $49/mo for 1,800 credits, $149/mo for 6,000 credits) and pay-per-call HTTP 402 agent endpoints (x402 USDC on Base and Stripe MPP on Tempo USDC.e) are also available. Credits spent on work email lookups are automatically refunded if no verified address is found.

## Examples

- `examples/batch-lead-list.mjs`: Plain-English B2B prospect search and verified email delivery.
- `examples/express-enrich-route.mjs`: Inbound Express lead enrichment webhook.
- Run tests: `npm test`
