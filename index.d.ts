export declare const DEFAULT_BASE_URL: string;
export declare const DEFAULT_TIMEOUT_MS: number;
export declare const SDK_VERSION: string;

export interface PeopleSearchClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

export interface SearchPeopleOptions {
  filters?: Record<string, unknown>;
  limit?: number;
  page?: string;
  drop?: string[];
  /** With a key: once the account's free searches are used, this search costs 1 credit (only when it finds somebody) instead of being refused. A free search is never charged; `charged` in the answer says which it was. */
  payPastFree?: boolean;
  /** Whom it is for, in your own words (a customer's number, up to 100 characters): `usage()` gives it back. */
  reference?: string | number;
}

export interface SearchCompaniesOptions {
  filters?: Record<string, unknown>;
  limit?: number;
  page?: string;
}

export interface DeliverPeopleOptions {
  filters?: Record<string, unknown>;
  count?: number;
  page?: string;
  drop?: string[];
  withEmail?: boolean;
  /** Only people this account has not unlocked yet: for a script that runs on a schedule. */
  newOnly?: boolean;
}

export type CompanyInput = string | { linkedin_url?: string; website?: string; name?: string };

export interface PeopleAtCompaniesOptions {
  who?: string;
  query?: string;
  filters?: Record<string, unknown>;
  perCompany?: number;
  withEmail?: boolean;
}

export interface FindHiringManagerInput {
  job?: string;
  company?: string;
  site?: string;
  place?: string;
  post?: string;
  wait?: number;
}

export interface FindWorkEmailInput {
  firstname: string;
  lastname: string;
  companyOrDomain: string;
}

export interface FindLinkedInProfileInput {
  firstname: string;
  lastname: string;
  companyOrDomain?: string;
  jobTitle?: string;
}

export interface UsageEntry {
  entry: string;
  at: string;
  /** Above 0: used. Below 0: given back. */
  credits: number;
  /** `people`: several opened in one deliver call. `search`: one past the free ones. `lookup`: a tool, named in `lookup`. */
  what: "person" | "email" | "people" | "search" | "lookup" | "other";
  /** The person, by the id their unlock gave you. */
  id: string | null;
  lookup: string | null;
  /** Whom it was for: the `reference` you sent with the call. `createPeopleSearchHandler` sends your `customerId`. */
  reference: string | null;
}
export interface UsagePage {
  ok: true;
  usage: UsageEntry[];
  next: string | null;
  checkedAt: string;
}

/** "person": the request named this person. "same_name": it gave only a name, and this is somebody of that name. */
export type RemovalMatch = "person" | "same_name";

export interface NamedPerson {
  id?: string | number;
  linkedinUrl?: string | null;
  email?: string | null;
  name?: string | null;
  company?: string | null;
}

export interface RemovalsPage {
  ok: true;
  removed: { id: string; match: RemovalMatch; removedAt: string }[];
  more: boolean;
  /** Pass this as the next `since`. */
  checkedAt: string;
}

export class PeopleSearchError extends Error {
  statusCode: number | null;
  payload: Record<string, unknown> | null;
  constructor(message: string, statusCode?: number | null, payload?: Record<string, unknown> | null);
}

export declare const OPENAI_TOOLS: ReadonlyArray<{
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}>;

export class PeopleSearchClient {
  apiKey: string | null;
  baseUrl: string;
  timeoutMs: number;

  constructor(options?: string | PeopleSearchClientOptions);

  searchPeople(query?: string | null, opts?: SearchPeopleOptions): Promise<Record<string, unknown>>;
  searchCompanies(query?: string | null, opts?: SearchCompaniesOptions): Promise<Record<string, unknown>>;
  deliverPeople(query?: string | null, opts?: DeliverPeopleOptions): Promise<Record<string, unknown>>;
  /** Find the same role across up to 25 companies in one call (1 credit per new person, +1 per verified email found). */
  peopleAtCompanies(companies: CompanyInput[], opts?: PeopleAtCompaniesOptions): Promise<Record<string, unknown>>;
  /** Identify the most likely hiring manager for an open job posting (free preview with a reveal token). */
  findHiringManager(input: FindHiringManagerInput): Promise<Record<string, unknown>>;
  revealProfile(token: string, opts?: { withEmail?: boolean; reference?: string | number }): Promise<Record<string, unknown>>;
  /** `onlyIfStarted`: where a lookup started before stands, never starting (nor charging) one; `idle` when none was. */
  getWorkEmail(personId: string, opts?: { onlyIfStarted?: boolean; reference?: string | number }): Promise<Record<string, unknown>>;

  runTool(tool: string, input: Record<string, unknown>): Promise<Record<string, unknown>>;
  findWorkEmail(input: FindWorkEmailInput): Promise<Record<string, unknown>>;
  verifyEmail(email: string): Promise<Record<string, unknown>>;
  reverseEmailLookup(email: string): Promise<Record<string, unknown>>;
  findCompanyEmails(domainOrCompany: string): Promise<Record<string, unknown>>;
  findLinkedInProfile(input: FindLinkedInProfileInput): Promise<Record<string, unknown>>;
  lookupLinkedInProfile(url: string): Promise<Record<string, unknown>>;
  findLinkedInEmail(url: string): Promise<Record<string, unknown>>;
  lookupCompany(url: string): Promise<Record<string, unknown>>;

  companyIntel(domain: string): Promise<Record<string, unknown>>;
  domainWhois(domain: string): Promise<Record<string, unknown>>;
  websiteContacts(domain: string): Promise<Record<string, unknown>>;
  techStack(domain: string): Promise<Record<string, unknown>>;
  emailProvider(domain: string): Promise<Record<string, unknown>>;
  companyJobs(domain: string): Promise<Record<string, unknown>>;
  impressumLookup(domain: string): Promise<Record<string, unknown>>;
  sslCtLookup(domain: string): Promise<Record<string, unknown>>;
  githubOrgSignals(domain: string): Promise<Record<string, unknown>>;
  secEdgarFilings(domain: string): Promise<Record<string, unknown>>;

  credits(): Promise<Record<string, unknown>>;
  packs(): Promise<Record<string, unknown>>;
  checkout(opts?: { pack?: "starter" | "starter19" | "scale" | "agency" | "bulk299"; plan?: "monthly-starter" | "monthly-growth" | "monthly-agency" }): Promise<Record<string, unknown>>;
  contacts(opts?: { limit?: number; withEmail?: boolean }): Promise<Record<string, unknown>>;

  /** The people your account unlocked who were removed since a moment, by the id each unlock gave you. Free. */
  removals(opts?: { since?: string; limit?: number }): Promise<RemovalsPage>;
  /** What your credits went to since a moment, one entry per charge and return. Pass `next` as `page` until it is null, and
   *  `checkedAt` as the `since` of the next run: every entry then comes once. Free. */
  usage(opts?: { since?: string; limit?: number; page?: string }): Promise<UsagePage>;
  /** Which of the people you hold are removed (up to 500 a call). Free. */
  checkRemovals(people: NamedPerson[]): Promise<{ ok: true; checked: number; removed: { index: number; id: string | number | null; match: RemovalMatch }[]; unreadable: number[] }>;
  /** Pass on a person's request to be removed: a linkedinUrl, an email, or a name with their company. Free. */
  requestRemoval(person: NamedPerson & { message?: string }): Promise<{ ok: true; removed: true; requestId: string }>;

  runOpenAITool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export default PeopleSearchClient;
