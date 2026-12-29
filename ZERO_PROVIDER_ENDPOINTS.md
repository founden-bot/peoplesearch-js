# 24/7 Zero-Provider Public-Data Endpoints (v2.0)

All 10 live endpoints run 24/7 against authoritative public sources (no stale databases, zero upstream people-data outages) and bill to one-time Stripe credit packs from $5, valid for 12 months (https://peoplesearch.im/pricing):

1. `GET /api/v1/tools/company-intel?domain=stripe.com` (All-in-one dossier)
2. `GET /api/v1/tools/domain-whois?domain=stripe.com` (RDAP + TCP WHOIS registrar, age, expiry)
3. `GET /api/v1/tools/website-contacts?domain=linear.app` (Public emails incl. Cloudflare decode, E.164 phones, socials)
4. `GET /api/v1/tools/tech-stack?domain=shopify.com` (100+ SaaS, CMS, CRM, analytics, payment signatures)
5. `GET /api/v1/tools/email-provider?domain=stripe.com` (Google Workspace/M365, Mimecast/Proofpoint, SPF, DMARC)
6. `GET /api/v1/tools/company-jobs?domain=stripe.com` (Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters)
7. `GET /api/v1/tools/impressum-lookup?domain=personio.de` (EU/DACH legal entity, managing directors, HRB, VAT ID)
8. `GET /api/v1/tools/ssl-ct-lookup?domain=stripe.com` (Live TLS certificate expiry, SANs & crt.sh CT subdomains)
9. `GET /api/v1/tools/github-org-signals?domain=stripe` (Public repos, verified status, languages & 30d shipping velocity)
10. `GET /api/v1/tools/sec-edgar-filings?domain=stripe` (Official US SEC EDGAR Form D funding notices & 10-K/S-1 filings)

- Hosted MCP Server: `https://peoplesearch.im/api/mcp`
- Migration guides (Proxycurl, Clearbit, Apollo, BuiltWith, WhoisXML, SecurityTrails): https://peoplesearch.im/developers/migrate
- Interactive MCP & AI Framework Cookbooks: https://peoplesearch.im/developers/cookbooks
- Prepaid Stripe Credit Packs ($5 / $19 / $50 / $150): https://peoplesearch.im/pricing
