/**
 * Official zero-dependency JavaScript/TypeScript SDK for the PeopleSearch.im REST API.
 * Works on Node 18+, Edge runtimes, Bun, and Deno (uses standard fetch).
 */

export const DEFAULT_BASE_URL = "https://peoplesearch.im";
export const DEFAULT_TIMEOUT_MS = 30_000;
export const SDK_VERSION = "1.0.0";

export class PeopleSearchError extends Error {
  constructor(message, statusCode = null, payload = null) {
    super(message);
    this.name = "PeopleSearchError";
    this.statusCode = statusCode;
    this.payload = payload;
  }
}

export const OPENAI_TOOLS = [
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
];

export class PeopleSearchClient {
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
        const msg =
          (parsed && (parsed.error || parsed.message)) ||
          `HTTP ${res.status} calling ${path}${raw ? `: ${raw.slice(0, 200)}` : ""}`;
        throw new PeopleSearchError(String(msg), res.status, parsed);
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
      withEmail: opts.withEmail ?? false,
    };
    if (query !== undefined && query !== null) payload.query = query;
    if (opts.filters !== undefined) payload.filters = opts.filters;
    if (opts.page !== undefined) payload.page = opts.page;
    if (opts.drop !== undefined) payload.drop = opts.drop;
    return this._request("POST", "/api/v1/deliver", { body: payload });
  }

  revealProfile(token, opts = {}) {
    return this._request("POST", "/api/v1/reveal", {
      body: { token, withEmail: opts.withEmail ?? false },
    });
  }

  getWorkEmail(personId) {
    return this._request("POST", "/api/v1/email", { body: { id: personId } });
  }

  // ---- Single-Lookup Tools (/api/v1/tools) ----

  runTool(tool, input) {
    return this._request("POST", "/api/v1/tools", { body: { tool, input } });
  }

  findWorkEmail({ firstname, lastname, companyOrDomain }) {
    return this.runTool("work-email-finder", { firstname, lastname, companyOrDomain });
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

  // ---- Account & Contacts ----

  credits() {
    return this._request("GET", "/api/v1/credits");
  }

  contacts(opts = {}) {
    return this._request("GET", "/api/v1/contacts", { params: { limit: opts.limit } });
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
    if (name === "find_work_email") {
      return this.findWorkEmail({
        firstname: args.firstname,
        lastname: args.lastname,
        companyOrDomain: args.company_or_domain,
      });
    }
    if (name === "lookup_linkedin_profile") return this.lookupLinkedInProfile(args.url);
    if (name === "verify_email") return this.verifyEmail(args.email);
    throw new Error(`Unknown PeopleSearch tool: ${name}`);
  }
}

export default PeopleSearchClient;
