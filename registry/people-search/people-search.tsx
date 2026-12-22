"use client";

import * as React from "react";
import type { FailureAnswer, EmailAnswer, Person, PersonPreview, RevealAnswer, SearchAnswer } from "peoplesearch/server";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const OFFLINE: FailureAnswer = { ok: false, error: "unavailable", message: "People search is not available right now. Try again shortly." };

export interface PeopleSearchProps extends Omit<React.ComponentProps<"div">, "onSelect"> {
  /** Your route: app/api/people-search/route.ts */
  endpoint?: string;
  /** Called with each person your user opens, once their work email is settled. Save them to a list, a candidate or a deal. */
  onPerson?: (person: Person) => void;
  /** The search to open with. */
  defaultQuery?: string;
  placeholder?: string;
  /** Your page that says where these details come from and how a person can be taken out. */
  sourceHref?: string;
}

/** People search for your own users: a plain-words search, a list of people, and their contact details on demand. */
export function PeopleSearch({
  endpoint = "/api/people-search",
  onPerson,
  defaultQuery = "",
  placeholder = "Heads of Sales at software companies in Austin",
  sourceHref,
  className,
  ...props
}: PeopleSearchProps) {
  const [query, setQuery] = React.useState(defaultQuery);
  const [asked, setAsked] = React.useState("");
  const [answer, setAnswer] = React.useState<SearchAnswer | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<"search" | "more" | null>(null);
  const run = React.useRef(0);
  const fieldId = React.useId();

  async function search(text: string, page?: string) {
    if (!text) return;
    const mine = ++run.current;
    setBusy(page ? "more" : "search");
    setMessage(null);
    if (!page) setAnswer(null);
    const res = await ask<SearchAnswer>(endpoint, { action: "search", query: text, page });
    if (mine !== run.current) return; // a newer search is on screen
    setBusy(null);
    setAsked(text);
    if (!res.ok) return setMessage(res.message);
    setAnswer((before) => (page && before ? { ...res, people: [...before.people, ...res.people] } : res));
  }

  return (
    <div className={cn("w-full space-y-4", className)} {...props}>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void search(query.trim());
        }}
      >
        <label htmlFor={fieldId} className="sr-only">
          Who are you looking for?
        </label>
        <Input id={fieldId} type="search" autoComplete="off" value={query} placeholder={placeholder} onChange={(event) => setQuery(event.target.value)} />
        <Button type="submit" disabled={busy === "search" || !query.trim()}>
          Search
        </Button>
      </form>

      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {message ?? (answer ? summaryOf(answer) : null)}
      </p>

      {busy === "search" ? (
        <div className="space-y-3" aria-hidden>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : answer && answer.people.length > 0 ? (
        <ul className="divide-y rounded-lg border">
          {answer.people.map((person) => (
            <PersonRow key={person.key} preview={person} endpoint={endpoint} onPerson={onPerson} />
          ))}
        </ul>
      ) : null}

      {answer?.next ? (
        <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void search(asked, answer.next ?? undefined)}>
          {busy === "more" ? "Loading" : "Show more"}
        </Button>
      ) : null}

      {sourceHref && answer ? (
        <p className="text-sm text-muted-foreground">
          <a href={sourceHref} className="underline underline-offset-4">
            Where these details come from
          </a>
        </p>
      ) : null}
    </div>
  );
}

function PersonRow({ preview, endpoint, onPerson }: { preview: PersonPreview; endpoint: string; onPerson?: (person: Person) => void }) {
  const [person, setPerson] = React.useState<Person | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function open() {
    setBusy(true);
    setMessage(null);
    const res = await ask<RevealAnswer>(endpoint, { action: "reveal", token: preview.token });
    setBusy(false);
    if (!res.ok) return setMessage(res.message);
    let current = res.person;
    setPerson(current);
    // A work email is looked up live and can take up to a minute: ask again until it is settled, also when a new search
    // has replaced this list, so onPerson always gets the person your user opened.
    for (let i = 0; i < 12 && current.id && current.emailStatus === "searching"; i++) {
      await new Promise((done) => setTimeout(done, 5000));
      const later = await ask<EmailAnswer>(endpoint, { action: "email", id: current.id });
      if (!later.ok) break;
      current = { ...current, email: later.email, emailStatus: later.emailStatus };
      setPerson(current);
    }
    if (current.emailStatus === "searching") {
      current = { ...current, emailStatus: "not_found" };
      setPerson(current);
    }
    onPerson?.(current);
  }

  const details = person ? [person.title, person.company, person.location] : [preview.title, preview.industry, preview.location];
  const page = webUrl(person?.linkedinUrl);
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="font-medium">
          {page ? (
            <a href={page} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
              {person?.name}
            </a>
          ) : (
            (person?.name ?? preview.name)
          )}
        </p>
        <p className="text-sm text-muted-foreground">{details.filter(Boolean).join(" · ")}</p>
        {person ? <Email person={person} /> : null}
        {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      </div>
      {person ? null : (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void open()} className="shrink-0">
          {busy ? "Opening" : "Show contact"}
        </Button>
      )}
    </li>
  );
}

function Email({ person }: { person: Person }) {
  if (person.emailStatus === "searching") return <Skeleton className="h-5 w-48" aria-label="Looking for the work email" />;
  if (person.emailStatus === "found" && person.email) {
    return (
      <p className="text-sm">
        <a href={`mailto:${person.email}`} className="break-all underline underline-offset-4">
          {person.email}
        </a>
      </p>
    );
  }
  return person.emailStatus === "idle" ? null : <p className="text-sm text-muted-foreground">No work email found</p>;
}

function summaryOf(answer: SearchAnswer): string {
  if (answer.sample) return "Sample people, invented for testing";
  if (!answer.total) return "Nobody matched. Try a broader role or place.";
  return `${answer.total.toLocaleString("en-US")} ${answer.total === 1 ? "person" : "people"}`;
}

/** Only a web page opens as a link. */
function webUrl(value: string | null | undefined): string | null {
  return value && /^https?:\/\//i.test(value) ? value : null;
}

async function ask<T extends { ok: true }>(endpoint: string, body: Record<string, unknown>): Promise<T | FailureAnswer> {
  try {
    const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json()) as T | FailureAnswer;
  } catch {
    return OFFLINE;
  }
}
