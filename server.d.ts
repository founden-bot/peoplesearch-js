import type { RemovalMatch } from "./index.js";

export type PeopleSearchAction = "search" | "reveal" | "email";

/**
 * Who is asking. `credits` is what they have left with YOU, and a call that could cost more is refused before it is made:
 * opening a person needs 2 (1 without the email), also when they turn out to be opened before, which is free. An email
 * already on its way is still answered at 0, so somebody can end 1 below for each of those. Two calls at the same moment read the same number: lower it in one step.
 */
export interface PeopleSearchCaller {
  /** Your own number for this customer, not their name: it goes with the call to PeopleSearch.im and comes back in `client.usage()`. */
  customerId?: string | number | null;
  credits?: number;
}

export interface PeopleSearchUsage {
  customerId: string | number | null;
  action: PeopleSearchAction;
  /** What the call kept of your credits: 1 for a person, 1 more when their work email was found, and with `payPastFree` 1 for a search past the free ones. Misses are 0. */
  credits: number;
  personId: string | null;
}

export type PeopleSearchFailure = "unauthorized" | "out_of_credits" | "bad_request" | "empty_query" | "expired" | "removed" | "unavailable";

export interface PeopleSearchContext {
  action: PeopleSearchAction;
  /** On `email`: the person asked for, the `id` you got when they were opened. Refuse one this customer never opened. */
  personId: string | null;
  /** Express's, Fastify's or Node's own request when `toNodeHandler` wraps the handler (`req.user`, `req.session`). */
  req?: any;
}

export interface PeopleSearchHandlerOptions {
  /** Your API key. Left out: the PEOPLESEARCH_API_KEY environment variable. */
  apiKey?: string;
  /** Runs before every call. Return who is asking, or null to refuse (401, nothing spent). */
  authorize: (request: Request, context: PeopleSearchContext) => PeopleSearchCaller | true | null | undefined | false | Promise<PeopleSearchCaller | true | null | undefined | false>;
  /** After a call that kept credits: count it against the customer. */
  onUsage?: (usage: PeopleSearchUsage) => void | Promise<void>;
  /** What went wrong on your side of it (no credits left, a wrong key). Your user only reads "not available right now". */
  onError?: (error: unknown, context: { action: PeopleSearchAction; customerId: string | number | null }) => void | Promise<void>;
  /** Look up the work email when a person is opened (default true). A request can say otherwise. */
  withEmail?: boolean;
  /** Go on searching once your account's free searches are used: 1 credit a search, only when it finds somebody (default false: such a search is refused and `onError` says why). */
  payPastFree?: boolean;
  /** People per page, 1 to 25 (default 10). */
  pageSize?: number;
  /** The words your user reads for each failure. */
  messages?: Partial<Record<PeopleSearchFailure, string>>;
  /** Answer with invented sample people. On by itself when there is no key outside production. */
  sample?: boolean;
  baseUrl?: string;
  timeoutMs?: number;
  /** For your own tests: answers in place of our API. Give any `apiKey` with it, since without one you get sample people. */
  fetch?: typeof globalThis.fetch;
}

/** One person in a result list, before they are opened. */
export interface PersonPreview {
  key: string;
  token: string;
  name: string | null;
  title: string | null;
  industry: string | null;
  companySize: number | null;
  location: string | null;
  /** How likely a work email is found for them, known before they are opened. People who fit equally come likeliest first. */
  emailChance: "good" | "fair" | "poor" | null;
}

export interface Person {
  /** Keep this with the person: syncRemovals names people by it. */
  id: string | null;
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  company: string | null;
  companyWebsite: string | null;
  companyIndustry: string | null;
  companySize: number | null;
  location: string | null;
  linkedinUrl: string | null;
  about: string | null;
  email: string | null;
  emailStatus: "found" | "searching" | "not_found" | "idle";
}

export type SearchAnswer = { ok: true; sample?: true; total: number; people: PersonPreview[]; next: string | null; widened: string[] };
export type RevealAnswer = { ok: true; sample?: true; person: Person };
export type EmailAnswer = { ok: true; sample?: true; id: string; email: string | null; emailStatus: "found" | "searching" | "not_found" };
export type FailureAnswer = { ok: false; error: PeopleSearchFailure; message: string };

export declare const DEFAULT_MESSAGES: Record<PeopleSearchFailure, string>;

/** The people search for your own users: a standard Request in, a standard Response out. */
export declare function createPeopleSearchHandler(options: PeopleSearchHandlerOptions): (request: Request, node?: any) => Promise<Response>;

/** The same handler for Express, Fastify or plain Node. */
export declare function toNodeHandler(handler: (request: Request, node?: any) => Promise<Response>): (req: any, res: any) => Promise<void>;

/** Once a day: take the people who asked out of our data out of your product. Throws when the list could not be read. */
export declare function syncRemovals(options: {
  apiKey?: string;
  since?: string | Date | null;
  onRemoved: (removed: { id: string; match: RemovalMatch; removedAt: string }[]) => void | Promise<void>;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}): Promise<{ removed: number; checkedAt: string }>;
