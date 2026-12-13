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
  page?: number;
  drop?: string[];
}

export interface SearchCompaniesOptions {
  filters?: Record<string, unknown>;
  limit?: number;
  page?: number;
}

export interface DeliverPeopleOptions {
  filters?: Record<string, unknown>;
  count?: number;
  page?: number;
  drop?: string[];
  withEmail?: boolean;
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
  revealProfile(token: string, opts?: { withEmail?: boolean }): Promise<Record<string, unknown>>;
  getWorkEmail(personId: string): Promise<Record<string, unknown>>;

  runTool(tool: string, input: Record<string, unknown>): Promise<Record<string, unknown>>;
  findWorkEmail(input: FindWorkEmailInput): Promise<Record<string, unknown>>;
  verifyEmail(email: string): Promise<Record<string, unknown>>;
  reverseEmailLookup(email: string): Promise<Record<string, unknown>>;
  findCompanyEmails(domainOrCompany: string): Promise<Record<string, unknown>>;
  findLinkedInProfile(input: FindLinkedInProfileInput): Promise<Record<string, unknown>>;
  lookupLinkedInProfile(url: string): Promise<Record<string, unknown>>;
  findLinkedInEmail(url: string): Promise<Record<string, unknown>>;
  lookupCompany(url: string): Promise<Record<string, unknown>>;

  credits(): Promise<Record<string, unknown>>;
  contacts(opts?: { limit?: number }): Promise<Record<string, unknown>>;

  runOpenAITool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export default PeopleSearchClient;
