# peoplesearch

Official zero-dependency TypeScript/JavaScript SDK and CLI for [PeopleSearch.im](https://peoplesearch.im): plain-English B2B people and company search, live-verified work emails, email verification, LinkedIn enrichment, and OpenAI-compatible AI agent tool definitions.

- **Zero dependencies** (uses standard `fetch`; works on Node 18+, Edge, Bun, and Deno)
- **White-label people search UI, ready to embed**: a React component for Next.js or one HTML tag, for the users of your own product ([how](#put-people-search-in-your-own-product)). Show the results to your own customers under [partner terms you accept online](https://peoplesearch.im/data-partners), from $19 a month
- **Full TypeScript definitions** included, dual ESM + CommonJS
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

// 3. Find the same role across up to 25 target companies in one call
const accountLeads = await client.peopleAtCompanies(["stripe.com", "linear.app", "vercel.com"], {
  who: "VP of Sales or Head of Growth",
  perCompany: 2,
  withEmail: true,
});

// 4. Find a verified work email by name and company domain
const email = await client.findWorkEmail({
  firstname: "Patrick",
  lastname: "Collison",
  companyOrDomain: "stripe.com",
});

// 5. Verify an email address in real time
const check = await client.verifyEmail("jane@example.com");
```

Running it on a schedule? The same request brings the same people, and the ones you own are free. Add `newOnly: true` to skip everyone your account has unlocked before, so each run brings the next people.

## Put people search in your own product

Building an ATS, a CRM, a sourcing or an outreach tool? Your users can search people and get their work email inside it, under your own name. Your key stays on your server, your own sign-in decides who may use it, and nothing they see mentions us.

**Next.js with shadcn/ui.** One command adds the search, its server route and the daily removals job:

```bash
npx shadcn@latest add https://peoplesearch.im/r/people-search.json
```

It shows invented sample people until you set `PEOPLESEARCH_API_KEY`, so you can see it before you have a key.

**Any JavaScript server** (Remix, SvelteKit, Hono, Bun, Workers; Express and Fastify through `toNodeHandler`):

```ts
import { createPeopleSearchHandler } from "peoplesearch/server";

export const POST = createPeopleSearchHandler({
  authorize: async (request) => {
    const user = await currentUser(request); // your own sign-in
    return user ? { customerId: user.companyId } : null; // null: refused, nothing spent
  },
  onUsage: async ({ customerId, credits }) => meter(customerId, credits),
});
```

In Express, wrap it in `toNodeHandler` and read your own signed-in user from the second argument: `authorize: (request, { req }) => (req.user ? { customerId: req.user.companyId } : null)`.

**What is counted.** Opening a person counts 1 credit, and their work email 1 more once it is found. Somebody you opened before and a call that fails count 0. Once a day, `client.usage({ since })` lists every credit your account used or got back, with the person and your `customerId` as `reference`, so you can settle your count or bill from that list alone, also for an answer that got lost. Return `credits` from `authorize` to give a customer an allowance: opening a person needs 2 left (1 without the email), and an email already on its way still arrives at 0, so somebody can end 1 below for each of those.

Searching is free, up to a daily number that grows with what you spend. If your users look around more than that, add `payPastFree: true`: a search past the free ones (each page of results is one) then costs 1 credit, only when it finds somebody, and `onUsage` reports it with `action: "search"`. Without it such a search is refused and `onError` says why.

**Any page, without React.** The same search as one HTML tag that talks to your route:

```html
<script type="module" src="/js/people-search.js"></script> <!-- node_modules/peoplesearch/element.mjs, served by you -->
<people-search endpoint="/api/people-search"></people-search>
```

**People who opt out leave your product too.** `syncRemovals` names the people you opened who asked out of the data since the last run (`match: "same_name"` means somebody gave only a name: hide that person, and check that it is them before you delete), and `client.requestRemoval` passes on a request one of them sent you. Both are free.

You may sell this to your own customers once you accept the [partner terms](https://peoplesearch.im/legal/partner-terms) online. No sales call and no minimum: take a [monthly plan from $19](https://peoplesearch.im/data-partners#prices) or a prepaid pack. The whole guide, with Python and PHP: https://peoplesearch.im/developers/embed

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
2. Top up anytime with one-time prepaid Stripe credit packs at [peoplesearch.im/pricing](https://peoplesearch.im/pricing) (credits are valid for 12 months, zero seat fees, no required subscription):

| Pack | Price (One-Time) | Credits | Cost / Credit | Typical Output |
| :--- | :--- | :--- | :--- | :--- |
| Trial | $5 | 100 | $0.050 | ~50 full profiles with verified work emails |
| Starter | $19 | 500 | $0.038 | ~250 full profiles with verified work emails |
| Scale | $50 | 1,800 | $0.028 | ~900 full profiles with verified work emails |
| Agency | $150 | 5,600 | $0.027 | ~2,800 full profiles with verified work emails |
| Enterprise Bulk | $299 | 11,000 | $0.027 | ~5,500 full profiles with verified work emails |
| Volume Team | $499 | 19,000 | $0.026 | ~9,500 full profiles with verified work emails |

Optional monthly rollover plans ($19/mo for 600 credits, $49/mo for 1,800 credits, $149/mo for 6,000 credits) and pay-per-call HTTP 402 agent endpoints (x402 USDC on Base and Stripe MPP on Tempo USDC.e) are also available. Credits spent on work email lookups are automatically refunded if no verified address is found.

## Examples

- `examples/batch-lead-list.mjs`: Plain-English B2B prospect search and verified email delivery.
- `examples/express-enrich-route.mjs`: Inbound Express lead enrichment webhook.
- Run tests: `npm test`

## Postman API Network & HTTP 402 Pay-Per-Call (x402 / Stripe MPP)

- **Public Postman Workspace (all 29 live endpoints):** [PeopleSearch.im on Postman API Network](https://www.postman.com/peoplesearchim/peoplesearch-im-people-search-email-finder-api/overview)
- **16 HTTP 402 Pay-Per-Call Endpoints (no API key or subscription):** [`/.well-known/x402.json`](https://peoplesearch.im/.well-known/x402.json) covers 6 instant company/domain intelligence endpoints ($0.01 to $0.02/call) plus 6 B2B people and verified email endpoints over Base USDC (x402) and Stripe MPP.
- **Full OpenAPI 3.1 Spec:** [`https://peoplesearch.im/openapi.json`](https://peoplesearch.im/openapi.json)

## More Developer Guides & Templates

- **HTTP 402 Pay-Per-Call (x402 & Stripe MPP, zero signup):** https://peoplesearch.im/developers/x402
- **CLI & GitHub Action (`founden-bot/peoplesearch-action@v1`):** https://peoplesearch.im/developers/cli
- **Ready-to-Run Templates (Clay, n8n, LangChain, CrewAI, OpenAI Agents):** https://peoplesearch.im/developers/templates
- **Remote MCP Server (Claude, ChatGPT, Cursor, Windsurf):** https://peoplesearch.im/mcp
- **One-Time Credit Packs (from $5, valid for 12 months):** https://peoplesearch.im/pricing

## AI Assistants, MCP & Live Docs (Claude, Perplexity, Gemini CLI, Cursor, Codex)

- **Remote MCP Server (OAuth 2.1 or API key):** `https://peoplesearch.im/api/mcp` ([setup guides for Claude, Perplexity, Gemini CLI, Cursor, Windsurf, Codex & VS Code](https://peoplesearch.im/developers/cookbooks))
- **Official Claude Plugin:** [PeopleSearch in the Claude Plugin Directory](https://claude.ai/plugins/id/2b4a1146-dc3a-4763-9255-5293552d882d%40anthropic-plugin-directory?via=directory)
- **Official Gemini CLI Extension:** `gemini extensions install https://github.com/founden-bot/peoplesearch-mcp`
- **Reusable Agent Skills (`skills.sh`):** `npx -y skills add founden-bot/peoplesearch-mcp`
- **Live Docs via Context7 MCP:** `/founden-bot/peoplesearch-mcp`, `/founden-bot/peoplesearch-python`, `/founden-bot/peoplesearch-js`
- **Verified n8n Cloud Node:** `n8n-nodes-peoplesearch` ([n8n guide](https://peoplesearch.im/developers/n8n))
- **16 Pay-Per-Call HTTP 402 Endpoints (x402 Base USDC & Tempo MPP):** [peoplesearch.im/developers/x402](https://peoplesearch.im/developers/x402)

## Multi-Assistant MCP & Q1 2027 Prospecting

Use the same PeopleSearch.im API key and shared credit balance ($0 seat fees) across every AI assistant:

- **Claude (Claude.ai, Desktop, Claude Code):** [Claude MCP & Official Plugin Guide](https://peoplesearch.im/mcp/claude)
- **Perplexity (Desktop, Comet, Sonar workflows):** [Perplexity MCP Prospecting Guide](https://peoplesearch.im/mcp/perplexity)
- **Gemini CLI:** Official Gemini CLI Extensions Gallery (`gemini extensions install https://github.com/founden-bot/peoplesearch-mcp`)
- **Pricing:** 10 free credits on signup, Monthly Rollover Plans from $19/mo (unused credits roll over for up to 12 months, cancel anytime), or one-time packs from $5 (valid for 12 months) at [peoplesearch.im/pricing](https://peoplesearch.im/pricing).

## High-Volume Packs ($5 to $499), Auto-Top-Up & Teams

- **One-time prepaid packs (valid for 12 months, $0 seat fees):** Trial **$5** (100 cr; 150 cr with week-1 +50% Welcome bonus), Starter **$19** (500 cr), Scale **$50** (1,800 cr), Agency **$150** (5,600 cr), Enterprise Bulk **$299** (11,000 cr), and Volume Team **$499** (19,000 cr, $0.026/cr).
- **Threshold Auto-Top-Up:** Opt in on any $19 to $499 pack so your balance refills automatically at 50 credits (configurable threshold 5 to 10,000 cr and monthly cap up to $20,000/mo, off anytime).
- **Verified-only CSV deliverability & zero duplicate spend:** Separate mail-server-confirmed (`Verified`) addresses from uncertain rows, refund unfound emails automatically, skip previously unlocked people (`newOnly` / `new_only`), and download instant Stripe PDF team invoices.
- **Built for recruiters, outbound sales teams, researchers, and AI-agent developers:** Estimate shared team credit pools at <https://peoplesearch.im/teams?utm_source=github&utm_medium=readme>, or read the [2027 pay-as-you-go contact lookup guide](https://peoplesearch.im/blog/pay-as-you-go-b2b-contact-lookup-without-annual-contracts-2027?utm_source=github&utm_medium=readme).


## Live Q1 2027 Accuracy Benchmark (Measured Production Traffic)

Measured across **1,000 external production searches** and **953 completed external work-email lookups** (rolling 30-day window ending 2 Jan 2027, internal accounts excluded; full CSV/JSON data and playbooks in [founden-bot/peoplesearch-workflows/accuracy-benchmark-q1-2027](https://github.com/founden-bot/peoplesearch-workflows/tree/main/accuracy-benchmark-q1-2027)):

- **Plain-English search match rate:** **85.7%** overall (**89.0%** industry+geo+role, **88.0%** company+role, **80.1%** person-name)
- **Live verified work-email hit rate:** **53.4%** overall (**61.1%** Recruiting/HR/Talent, **60.0%** C-Suite/Founders, **55.0%** Finance/Ops/Legal)
- **Zero risk on misses:** **100%** automatic 1-credit refund whenever no verified work email is found (**71,035 refunds** issued all-time)
- **Q1 2027 Monthly Rollover Plans (20% off Month 1 through Jan 15):** Starter **$15.20 mo 1** ($19/mo, 600 cr), **Growth $39.20 mo 1** ($49/mo, 1,800 cr/mo, rolls over 12 months), Agency **$119.20 mo 1** ($149/mo, 6,000 cr/mo), or one-time packs from **$5 Trial (150 cr with +50% first-pack welcome bonus)** at [peoplesearch.im/pricing](https://peoplesearch.im/pricing).


## Run Live Worked Examples in One Click (Google Colab & AWS Marketplace)

- **Q1 Recruiting & Hiring Manager Sprint:** [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/founden-bot/peoplesearch-python/blob/main/examples/notebooks/q1_recruiting_hiring_manager_sprint.ipynb)
- **25-Domain B2B Company-List Enrichment:** [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/founden-bot/peoplesearch-python/blob/main/examples/notebooks/q1_b2b_company_list_enrichment.ipynb)
- **Claude, Gemini & Perplexity MCP Agent:** [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/founden-bot/peoplesearch-python/blob/main/examples/notebooks/q1_claude_gemini_perplexity_mcp_agent.ipynb)
- **Enterprise AWS Marketplace ($0.04/credit metered hourly, AWS Standard Contract):** [peoplesearch.im/developers/aws-marketplace](https://peoplesearch.im/developers/aws-marketplace)
- **Audited Q1 2027 Live Accuracy Benchmark (Zero PII, CC-BY-4.0):** [DOI 10.5281/zenodo.25889070](https://zenodo.org/records/25889070)

## Claude, Perplexity, Gemini & TypeScript Ecosystem

- **Claude Code Skill, Gemini CLI Extension & Perplexity Sonar Kit:** https://github.com/founden-bot/peoplesearch-claude-gemini-perplexity-kit
- **Vercel AI SDK (Claude / Gemini / Perplexity):** `npm install peoplesearch-ai-sdk@2.2.0`
- **Mastra AI Agents:** `npm install mastra-peoplesearch@1.0.0`
- **Windmill Workflows:** `npm install windmill-peoplesearch@1.0.0`
- **Proxycurl Drop-in Replacement:** `npm install peoplesearch-proxycurl-shim@1.2.0`
- **Q1 2027 Verified Accuracy Dataset (DOI):** https://doi.org/10.5281/zenodo.25889070
