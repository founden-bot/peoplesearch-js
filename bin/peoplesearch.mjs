#!/usr/bin/env node
/**
 * PeopleSearch.im CLI: search people, find verified work emails, verify addresses, or check credits.
 * Usage:
 *   npx peoplesearch search "Heads of Sales at SaaS companies in Austin"
 *   npx peoplesearch email "Patrick" "Collison" "stripe.com"
 *   npx peoplesearch verify "name@company.com"
 *   npx peoplesearch credits
 */
import { PeopleSearchClient, SDK_VERSION } from "../index.mjs";

const [cmd, ...args] = process.argv.slice(2);

function help() {
  console.log(`PeopleSearch.im CLI (v${SDK_VERSION})

Usage:
  peoplesearch search "<plain-English query>" [--limit 5]
  peoplesearch deliver "<plain-English query>" [--count 5] [--with-email]
  peoplesearch email <firstname> <lastname> <company-or-domain>
  peoplesearch verify <email>
  peoplesearch credits

Environment:
  PEOPLESEARCH_API_KEY   Your API key from https://peoplesearch.im/developers

MCP server (Claude, Cursor, Windsurf, Codex):
  npx -y peoplesearch-mcp
`);
}

async function main() {
  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    help();
    return;
  }
  const client = new PeopleSearchClient();
  if (cmd === "search") {
    const query = args.filter((a) => !a.startsWith("--")).join(" ").trim();
    if (!query) {
      console.error("Provide a search query.");
      process.exit(1);
    }
    const limIdx = args.indexOf("--limit");
    const limit = limIdx >= 0 ? Number(args[limIdx + 1]) : 5;
    const res = await client.searchPeople(query, { limit: Number.isFinite(limit) ? limit : 5 });
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  if (cmd === "deliver") {
    const query = args.filter((a) => !a.startsWith("--")).join(" ").trim();
    if (!query) {
      console.error("Provide a search query.");
      process.exit(1);
    }
    const cntIdx = args.indexOf("--count");
    const count = cntIdx >= 0 ? Number(args[cntIdx + 1]) : 5;
    const withEmail = args.includes("--with-email");
    const res = await client.deliverPeople(query, { count: Number.isFinite(count) ? count : 5, withEmail });
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  if (cmd === "email") {
    const [firstname, lastname, companyOrDomain] = args;
    if (!firstname || !lastname || !companyOrDomain) {
      console.error("Usage: peoplesearch email <firstname> <lastname> <company-or-domain>");
      process.exit(1);
    }
    const res = await client.findWorkEmail({ firstname, lastname, companyOrDomain });
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  if (cmd === "verify") {
    const [email] = args;
    if (!email) {
      console.error("Usage: peoplesearch verify <email>");
      process.exit(1);
    }
    const res = await client.verifyEmail(email);
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  if (cmd === "credits") {
    const res = await client.credits();
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  console.error(`Unknown command: ${cmd}`);
  help();
  process.exit(1);
}

main().catch((err) => {
  console.error(err?.message || String(err));
  process.exit(1);
});
