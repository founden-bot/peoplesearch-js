/**
 * peoplesearch/element: the people search as one HTML tag, for a product that is not built in React (Vue, Svelte,
 * Angular, Rails, Laravel, Django, plain HTML). Serve this file from your own site:
 *
 *   <script type="module" src="/js/people-search.js"></script>
 *   <people-search endpoint="/api/people-search"></people-search>
 *
 * It talks only to YOUR endpoint (peoplesearch/server, or the same three answers from any backend). It fires a
 * `person` event with the opened person in `event.detail`, so your page can save them. Colours, font and corners come
 * from the page around it: --people-search-accent, --people-search-border, --people-search-muted, --people-search-radius.
 */

const CSS = `
:host{display:block;font:inherit;color:inherit;--a:var(--people-search-accent,#111827);--b:var(--people-search-border,#e5e7eb);--m:var(--people-search-muted,#6b7280);--r:var(--people-search-radius,10px)}
*{box-sizing:border-box}
form{display:flex;gap:8px;flex-wrap:wrap}
input{flex:1 1 200px;min-width:0;font:inherit;font-size:16px;color:inherit;background:transparent;border:1px solid var(--b);border-radius:var(--r);padding:10px 12px}
button{font:inherit;cursor:pointer;border-radius:var(--r);padding:10px 14px;border:1px solid var(--b);background:transparent;color:inherit;white-space:nowrap}
form button{background:var(--a);border-color:var(--a);color:var(--people-search-accent-text,#fff)}
button:disabled{opacity:.55;cursor:default}
input:focus-visible,button:focus-visible{outline:2px solid var(--a);outline-offset:2px}
.note{color:var(--m);font-size:.875em;margin:12px 0 0}
ul{list-style:none;margin:12px 0 0;padding:0;border:1px solid var(--b);border-radius:var(--r)}
li{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px;border-top:1px solid var(--b)}
li:first-child{border-top:0}
.who{min-width:0}
.name{font-weight:600}
.line{color:var(--m);font-size:.875em;overflow-wrap:anywhere}
.more{margin-top:12px}
@media (max-width:420px){li{flex-wrap:wrap}li button{width:100%}}
`;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== ""));
  return node;
};

/** Only a web page opens as a link: an address from data never becomes a script. */
const webUrl = (v) => (typeof v === "string" && /^https?:\/\//i.test(v) ? v : null);

export class PeopleSearchElement extends (globalThis.HTMLElement ?? class {}) {
  #root;
  #list;
  #note;
  #more;
  #button;
  #run = 0;
  #query = "";

  connectedCallback() {
    if (this.#root) return;
    this.#root = this.attachShadow({ mode: "open" });
    const input = el("input", { type: "search", name: "query", autocomplete: "off", placeholder: this.getAttribute("placeholder") || "Heads of Sales at software companies in Austin" });
    input.setAttribute("aria-label", this.getAttribute("label") || "Who are you looking for?");
    this.#button = el("button", { type: "submit", textContent: "Search" });
    const form = el("form", {}, input, this.#button);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.#query = input.value.trim();
      this.#search(null);
    });
    this.#note = el("p", { className: "note" });
    this.#note.setAttribute("role", "status");
    this.#list = el("ul", { hidden: true });
    this.#more = el("button", { type: "button", className: "more", hidden: true, textContent: "Show more" });
    this.#root.append(el("style", { textContent: CSS }), form, this.#note, this.#list, this.#more);
  }

  async #ask(body) {
    const res = await fetch(this.getAttribute("endpoint") || "/api/people-search", {
      method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", ...(this.headers || {}) }, body: JSON.stringify(body),
    });
    return res.json().catch(() => ({ ok: false, message: "People search is not available right now. Try again shortly." }));
  }

  async #search(page) {
    if (!this.#query) return;
    const run = ++this.#run;
    this.#button.disabled = true;
    this.#more.hidden = true;
    if (!page) {
      this.#list.replaceChildren();
      this.#list.hidden = true;
    }
    this.#note.textContent = "Searching…";
    const res = await this.#ask({ action: "search", query: this.#query, ...(page ? { page } : {}) }).catch(() => ({ ok: false, message: "People search is not available right now. Try again shortly." }));
    if (run !== this.#run) return; // a newer search is on screen
    this.#button.disabled = false;
    if (!res.ok) {
      this.#note.textContent = res.message;
      return;
    }
    this.#note.textContent = res.sample ? "Sample people, invented for testing." : res.total ? `${res.total.toLocaleString()} ${res.total === 1 ? "person" : "people"}` : "Nobody matched. Try a broader role or place.";
    this.#list.append(...res.people.map((p) => this.#row(p)));
    this.#list.hidden = !this.#list.children.length;
    this.#more.hidden = !res.next;
    this.#more.onclick = () => this.#search(res.next);
  }

  #row(p) {
    const name = el("div", { className: "name", textContent: p.name || "" });
    const who = el("div", { className: "who" }, name, el("div", { className: "line", textContent: [p.title, p.location].filter(Boolean).join(" · ") }));
    const button = el("button", { type: "button", textContent: "Show contact" });
    const row = el("li", {}, who, button);
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Opening…";
      const res = await this.#ask({ action: "reveal", token: p.token }).catch(() => ({ ok: false, message: "That did not go through. Try again." }));
      if (!res.ok) {
        button.disabled = false;
        button.textContent = "Show contact";
        who.append(el("div", { className: "line", textContent: res.message }));
        return;
      }
      button.remove();
      const person = res.person;
      const href = webUrl(person.linkedinUrl);
      name.replaceChildren(href ? el("a", { href, target: "_blank", rel: "noreferrer", textContent: person.name || p.name || "" }) : person.name || p.name || "");
      const mail = el("div", { className: "line" });
      who.lastChild.textContent = [person.title, person.company, person.location].filter(Boolean).join(" · ");
      who.append(mail);
      const show = (status, email) => {
        mail.replaceChildren(status === "found" && email ? el("a", { href: `mailto:${email}`, textContent: email }) : status === "searching" ? "Looking for the work email…" : status === "idle" ? "" : "No work email found");
      };
      show(person.emailStatus, person.email);
      for (let i = 0; person.emailStatus === "searching" && i < 12; i++) {
        await new Promise((done) => setTimeout(done, 5000));
        const later = await this.#ask({ action: "email", id: person.id }).catch(() => null);
        if (!later?.ok) break;
        person.email = later.email;
        person.emailStatus = later.emailStatus;
        show(person.emailStatus, person.email);
      }
      if (person.emailStatus === "searching") show("not_found", null);
      this.dispatchEvent(new CustomEvent("person", { detail: person, bubbles: true, composed: true }));
    });
    return row;
  }
}

if (typeof customElements !== "undefined" && !customElements.get("people-search")) customElements.define("people-search", PeopleSearchElement);
