// Plain-English B2B prospect search + verified work email delivery
import { PeopleSearchClient } from "peoplesearch";

const ps = new PeopleSearchClient({ apiKey: process.env.PEOPLESEARCH_API_KEY });

async function main() {
  const query = process.argv.slice(2).join(" ") || "VP of Sales at Series B SaaS companies in New York";
  const preview = await ps.searchPeople(query, { limit: 5 });
  console.log(`Matched ${preview.total} professionals for: "${query}"`);

  if (!process.env.PEOPLESEARCH_API_KEY) {
    console.log("Set PEOPLESEARCH_API_KEY (https://peoplesearch.im/developers) to unlock full profiles and verified emails.");
    return;
  }

  const delivered = await ps.deliverPeople(query, { count: 5, withEmail: true });
  for (const p of delivered.profiles || []) {
    console.log(`${p.name} | ${p.title} @ ${p.company} | ${p.email || "no email"} | ${p.linkedinUrl || ""}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
