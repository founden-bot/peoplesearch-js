import type { Person } from "./server.js";

/** <people-search endpoint="/api/people-search">: fires `person` (CustomEvent<Person>) when somebody is opened. */
export declare class PeopleSearchElement extends HTMLElement {
  /** Headers sent with every call to your endpoint, such as a CSRF token. */
  headers?: Record<string, string>;
}

declare global {
  interface HTMLElementTagNameMap {
    "people-search": PeopleSearchElement;
  }
  interface HTMLElementEventMap {
    person: CustomEvent<Person>;
  }
}
