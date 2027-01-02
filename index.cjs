/**
 * Official zero-dependency JavaScript/TypeScript SDK for the PeopleSearch.im REST API.
 * Works on Node 18+, Edge runtimes, Bun, and Deno (uses standard fetch).
 */

const DEFAULT_BASE_URL = "https://peoplesearch.im";
const DEFAULT_TIMEOUT_MS = 30_000;
const SDK_VERSION = "1.8.1";

class PeopleSearchError extends Error {
  constructor(message, statusCode = null, payload = null) {
    super(message);
    this.name = "PeopleSearchError";
    this.statusCode = statusCode;
    this.payload = payload;
  }
}

const OPENAI_TOOLS = [
  {
    type: "function",
    function: {
      name: "search_people",
      description:
        "Free plain-English B2B people search. Returns total match count, interpreted criteria, and masked previews.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Plain-English description of the people to find (role, company, location, industry).",
          },
          limit: { type: "integer", minimum: 1, maximum: 25 },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "deliver_people",
      description:
        "Unlock full B2B profiles matching a plain-English query, optionally with live verified work emails.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Plain-English search query." },
          count: { type: "integer", minimum: 1, maximum: 100, default: 5 },
          with_email: { type: "boolean", default: true },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_work_email",
      description:
        "Find and live-verify a person's work email from their first name, last name, and company or domain.",
      parameters: {
        type: "object",
        properties: {
          firstname: { type: "string" },
          lastname: { type: "string" },
          company_or_domain: { type: "string" },
        },
        required: ["firstname", "lastname", "company_or_domain"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_linkedin_profile",
      description:
        "Enrich a LinkedIn profile URL into structured role, company, experience, education, and skills JSON.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "Full LinkedIn profile URL (https://www.linkedin.com/in/...)." },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "verify_email",
      description: "Check in real time whether an email address is deliverable, undeliverable, risky, or unknown.",
      parameters: {
        type: "object",
        properties: { email: { type: "string" } },
        required: ["email"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "company_intel",
      description: "Live 24/7 public-web company and domain intelligence: website emails, phones, socials, tech stack, RDAP/WHOIS age, MX/SPF/DMARC, open ATS jobs, and legal directors (1 credit).",
      parameters: {
        type: "object",
        properties: { domain: { type: "string", description: "Company domain or website URL, e.g. stripe.com." } },
        required: ["domain"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "domain_whois",
      description: "Authoritative RDAP/WHOIS lookup returning registrar, creation date, domain age, expiry, nameservers, and DNSSEC (1 credit).",
      parameters: {
        type: "object",
        properties: { domain: { type: "string", description: "Domain name, e.g. stripe.com." } },
        required: ["domain"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "website_contacts",
      description: "Extract public emails, phone numbers, social links, and team LinkedIn profiles live from a company website (1 credit).",
      parameters: {
        type: "object",
        properties: { domain: { type: "string", description: "Website domain or URL, e.g. linear.app." } },
        required: ["domain"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_people_at_companies",
      description:
        "Find the same role across up to 25 target companies in one call, with optional live-verified work emails (1 credit per new person, +1 per email found; misses refunded).",
      parameters: {
        type: "object",
        properties: {
          companies: {
            type: "array",
            minItems: 1,
            maxItems: 25,
            items: { type: "string" },
            description: "1-25 company websites, LinkedIn company URLs, or company names.",
          },
          who: { type: "string", description: "Plain-English role to find at each company (e.g. 'VP of Sales or Founder')." },
          per_company: { type: "integer", minimum: 1, maximum: 10, default: 2 },
          with_email: { type: "boolean", default: true },
        },
        required: ["companies"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "tech_stack",
      description: "Detect CMS, ecommerce, analytics, CRM, payments, CDN/hosting, and JS frameworks on any live website (1 credit).",
      parameters: {
        type: "object",
        properties: { domain: { type: "string", description: "Website domain or URL, e.g. shopify.com." } },
        required: ["domain"],
      },
    },
  },
];

class PeopleSearchClient {
  constructor(options = {}) {
    const opts = typeof options === "string" ? { apiKey: options } : options || {};
    const envKey = typeof process !== "undefined" && process.env ? process.env.PEOPLESEARCH_API_KEY : "";
    this.apiKey = (opts.apiKey ?? envKey ?? "").trim() || null;
    this.baseUrl = (opts.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = opts.fetch ?? globalThis.fetch;
    if (typeof this.fetchImpl !== "function") {
      throw new Error("PeopleSearchClient requires fetch (Node 18+ or pass options.fetch).");
    }
  }

  async _request(method, path, { body, params } = {}) {
    let url = `${this.baseUrl}${path}`;
    if (params) {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null) qs.set(k, String(v));
      }
      const s = qs.toString();
      if (s) url = `${url}?${s}`;
    }

    const headers = {
      Accept: "application/json",
      "User-Agent": `peoplesearch-js/${SDK_VERSION}`,
    };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const raw = await res.text();
      let parsed = null;
      if (raw) {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = null;
        }
      }
      if (!res.ok) {
        const baseMsg =
          (parsed && (parsed.message || parsed.error)) ||
          `HTTP ${res.status} calling ${path}${raw ? `: ${raw.slice(0, 200)}` : ""}`;
        const buyUrl = parsed && parsed.topUp && typeof parsed.topUp.buyUrl === "string" ? parsed.topUp.buyUrl : null;
        const msg = buyUrl && !String(baseMsg).includes(buyUrl) ? `${baseMsg} Top up: ${buyUrl}` : String(baseMsg);
        throw new PeopleSearchError(msg, res.status, parsed);
      }
      return parsed ?? {};
    } catch (err) {
      if (err instanceof PeopleSearchError) throw err;
      throw new PeopleSearchError(`Network error calling ${path}: ${err?.message || String(err)}`, null, null);
    } finally {
      clearTimeout(timer);
    }
  }

  // ---- Core Search & Delivery ----

  searchPeople(query, opts = {}) {
    const payload = { entity: "people" };
    if (query !== undefined && query !== null) payload.query = query;
    if (opts.filters !== undefined) payload.filters = opts.filters;
    if (opts.limit !== undefined) payload.limit = opts.limit;
    if (opts.page !== undefined) payload.page = opts.page;
    if (opts.drop !== undefined) payload.drop = opts.drop;
    if (opts.payPastFree !== undefined) payload.payPastFree = Boolean(opts.payPastFree);
    if (opts.reference != null) payload.reference = opts.reference;
    return this._request("POST", "/api/v1/search", { body: payload });
  }

  searchCompanies(query, opts = {}) {
    const payload = { entity: "companies" };
    if (query !== undefined && query !== null) payload.query = query;
    if (opts.filters !== undefined) payload.filters = opts.filters;
    if (opts.limit !== undefined) payload.limit = opts.limit;
    if (opts.page !== undefined) payload.page = opts.page;
    return this._request("POST", "/api/v1/search", { body: payload });
  }

  deliverPeople(query, opts = {}) {
    const payload = {
      count: opts.count ?? 5,
    };
    if (opts.withEmail !== undefined) payload.withEmail = Boolean(opts.withEmail);
    if (opts.newOnly !== undefined) payload.newOnly = Boolean(opts.newOnly);
    if (query !== undefined && query !== null) payload.query = query;
    if (opts.filters !== undefined) payload.filters = opts.filters;
    if (opts.page !== undefined) payload.page = opts.page;
    if (opts.drop !== undefined) payload.drop = opts.drop;
    return this._request("POST", "/api/v1/deliver", { body: payload });
  }

  /** Find the same role across up to 25 companies in one call (websites, LinkedIn company pages, or names). */
  peopleAtCompanies(companies, opts = {}) {
    const payload = { companies: Array.isArray(companies) ? companies : [] };
    if (opts.who !== undefined && opts.who !== null) payload.who = opts.who;
    if (opts.query !== undefined && opts.query !== null) payload.query = opts.query;
    if (opts.filters !== undefined) payload.filters = opts.filters;
    if (opts.perCompany !== undefined) payload.perCompany = opts.perCompany;
    if (opts.withEmail !== undefined) payload.withEmail = Boolean(opts.withEmail);
    return this._request("POST", "/api/v1/companies/people", { body: payload });
  }

  /** Identify the most likely hiring manager for an open role (free preview returning a token for revealProfile). */
  findHiringManager(input = {}) {
    const body = {};
    if (input.job) body.job = input.job;
    if (input.company) body.company = input.company;
    if (input.site) body.site = input.site;
    if (input.place) body.place = input.place;
    if (input.post) body.post = input.post;
    if (input.wait !== undefined) body.wait = input.wait;
    return this._request("POST", "/api/v1/hiring-manager", { body });
  }

  revealProfile(token, opts = {}) {
    const body = { token };
    if (opts.withEmail !== undefined) body.withEmail = Boolean(opts.withEmail);
    if (opts.reference != null) body.reference = opts.reference;
    return this._request("POST", "/api/v1/reveal", { body });
  }

  getWorkEmail(personId, opts = {}) {
    return this._request("POST", "/api/v1/email", { body: { id: personId, ...(opts.onlyIfStarted ? { onlyIfStarted: true } : {}), ...(opts.reference != null ? { reference: opts.reference } : {}) } });
  }

  // ---- Single-Lookup Tools (/api/v1/tools) ----

  runTool(tool, input) {
    return this._request("POST", "/api/v1/tools", { body: { tool, input } });
  }

  findWorkEmail({ firstname, lastname, companyOrDomain }) {
    return this.runTool("work-email-finder", { firstname, lastname, domainOrCompany: companyOrDomain });
  }

  verifyEmail(email) {
    return this.runTool("email-verifier", { email });
  }

  reverseEmailLookup(email) {
    return this.runTool("reverse-email-lookup", { email });
  }

  findCompanyEmails(domainOrCompany) {
    return this.runTool("email-finder", { domainOrCompany });
  }

  findLinkedInProfile({ firstname, lastname, companyOrDomain, jobTitle }) {
    const input = { firstname, lastname };
    if (companyOrDomain) input.companyOrDomain = companyOrDomain;
    if (jobTitle) input.jobTitle = jobTitle;
    return this.runTool("linkedin-profile-finder", input);
  }

  lookupLinkedInProfile(url) {
    return this.runTool("linkedin-profile-lookup", { url });
  }

  findLinkedInEmail(url) {
    return this.runTool("linkedin-email-finder", { url });
  }

  lookupCompany(url) {
    return this.runTool("company-lookup", { url });
  }

  // ---- 24/7 Zero-Provider Public-Data Intelligence (/api/v1/tools/<tool>) ----

  companyIntel(domain) {
    return this._request("GET", "/api/v1/tools/company-intel", { params: { domain } });
  }

  domainWhois(domain) {
    return this._request("GET", "/api/v1/tools/domain-whois", { params: { domain } });
  }

  websiteContacts(domain) {
    return this._request("GET", "/api/v1/tools/website-contacts", { params: { domain } });
  }

  techStack(domain) {
    return this._request("GET", "/api/v1/tools/tech-stack", { params: { domain } });
  }

  emailProvider(domain) {
    return this._request("GET", "/api/v1/tools/email-provider", { params: { domain } });
  }

  companyJobs(domain) {
    return this._request("GET", "/api/v1/tools/company-jobs", { params: { domain } });
  }

  impressumLookup(domain) {
    return this._request("GET", "/api/v1/tools/impressum-lookup", { params: { domain } });
  }

  sslCtLookup(domain) {
    return this._request("GET", "/api/v1/tools/ssl-ct-lookup", { params: { domain } });
  }

  githubOrgSignals(domain) {
    return this._request("GET", "/api/v1/tools/github-org-signals", { params: { domain } });
  }

  secEdgarFilings(domain) {
    return this._request("GET", "/api/v1/tools/sec-edgar-filings", { params: { domain } });
  }

  // ---- Account, Billing & Contacts ----

  credits() {
    return this._request("GET", "/api/v1/credits");
  }

  packs() {
    return this._request("GET", "/api/v1/packs");
  }

  checkout(opts = {}) {
    const body = {};
    if (opts.plan) body.plan = opts.plan;
    else body.pack = opts.pack || "starter";
    return this._request("POST", "/api/v1/checkout", { body });
  }

  contacts(opts = {}) {
    const params = { limit: opts.limit };
    if (opts.withEmail !== undefined) params.withEmail = String(Boolean(opts.withEmail));
    return this._request("GET", "/api/v1/contacts", { params });
  }

  // ---- People who asked out of our data (free) ----

  /** The people your account unlocked who were removed since a moment, by the id each unlock gave you. */
  removals(opts = {}) {
    return this._request("GET", "/api/v1/removals", { params: { since: opts.since, limit: opts.limit } });
  }

  /** What your credits went to since a moment, one entry per charge and return: { usage, next, checkedAt }. Pass `next` as
   *  `page` until it is null, and `checkedAt` as the `since` of the next run. Free. */
  usage(opts = {}) {
    return this._request("GET", "/api/v1/usage", { params: { since: opts.since, limit: opts.limit, page: opts.page } });
  }

  /** Which of the people you hold are removed: up to 500 of { id?, linkedinUrl?, email?, name?, company? }. */
  checkRemovals(people) {
    return this._request("POST", "/api/v1/removals/check", { body: { people } });
  }

  /** Pass on a person's request to be removed. It takes effect at once, for every customer of ours. */
  requestRemoval(person) {
    return this._request("POST", "/api/v1/removals", { body: person });
  }

  // ---- Agent Helper ----

  runOpenAITool(name, args) {
    if (name === "search_people") return this.searchPeople(args.query, { limit: args.limit });
    if (name === "deliver_people") {
      return this.deliverPeople(args.query, {
        count: args.count ?? 5,
        withEmail: args.with_email ?? true,
      });
    }
    if (name === "find_people_at_companies") {
      return this.peopleAtCompanies(args.companies, {
        who: args.who,
        perCompany: args.per_company ?? 2,
        withEmail: args.with_email ?? true,
      });
    }
    if (name === "find_work_email") {
      return this.findWorkEmail({
        firstname: args.firstname,
        lastname: args.lastname,
        companyOrDomain: args.company_or_domain,
      });
    }
    if (name === "lookup_linkedin_profile") return this.lookupLinkedInProfile(args.url);
    if (name === "verify_email") return this.verifyEmail(args.email);
    if (name === "company_intel") return this.companyIntel(args.domain);
    if (name === "domain_whois") return this.domainWhois(args.domain);
    if (name === "website_contacts") return this.websiteContacts(args.domain);
    if (name === "tech_stack") return this.techStack(args.domain);
    if (name === "email_provider") return this.emailProvider(args.domain);
    if (name === "company_jobs") return this.companyJobs(args.domain);
    if (name === "ssl_ct_lookup") return this.sslCtLookup(args.domain);
    if (name === "github_org_signals") return this.githubOrgSignals(args.domain);
    if (name === "sec_edgar_filings") return this.secEdgarFilings(args.domain);
    throw new Error(`Unknown PeopleSearch tool: ${name}`);
  }
}


module.exports = {
  DEFAULT_BASE_URL,
  DEFAULT_TIMEOUT_MS,
  SDK_VERSION,
  PeopleSearchError,
  OPENAI_TOOLS,
  PeopleSearchClient,
  default: PeopleSearchClient,
};
