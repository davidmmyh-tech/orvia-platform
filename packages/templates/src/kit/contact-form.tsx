"use client";

import { type FormEvent, useState } from "react";
import { CONTACT_BOUNDS, CONTACT_KINDS, type ContactField, type ContactFormView, type ContactProblem, contactBody, contactProblems, problemsFromApi } from "./contact.ts";

type Sent = "idle" | "sending" | "done" | "failed" | "tooMany" | "closed";

const EMPTY = { kind: "", body: "", name: "", email: "", phone: "" };

/**
 * A shopper's message to the store (docs/features/sites/messages.md): the platform's, placed by
 * every template on its contact page, in the store's look (`.platform-page`). It talks only to its
 * own host; the sites app sends it on. Every state shows: what is wrong under its field, sending,
 * sent, too many, closed, and failed with what was typed kept. In a preview it is drawn and sends nothing.
 */
export function ContactForm({ form }: { form: ContactFormView }) {
  const { words } = form;
  // The contact page and the away bubble may both be on one page: each form's ids are its own.
  const id = form.source === "chat_away" ? "away" : "contact";
  const [input, setInput] = useState(EMPTY);
  const [problems, setProblems] = useState<ContactProblem[]>([]);
  const [sent, setSent] = useState<Sent>("idle");

  const problem = (field: ContactField) => problems.find((item) => item.field === field);
  const set = (field: keyof typeof EMPTY) => (event: { target: { value: string } }) => setInput((now) => ({ ...now, [field]: event.target.value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sent === "sending" || !form.action) return;
    const found = contactProblems(input, form.country);
    setProblems(found);
    if (found.length > 0) return;
    setSent("sending");
    try {
      const res = await fetch(form.action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(contactBody(input, form.language, form.source)) });
      if (res.ok) {
        setInput(EMPTY);
        return setSent("done");
      }
      if (res.status === 400) {
        const fromApi = problemsFromApi(((await res.json().catch(() => null)) as { details?: unknown } | null)?.details);
        if (fromApi.length > 0) {
          setProblems(fromApi);
          return setSent("idle");
        }
      }
      setSent(res.status === 429 ? "tooMany" : res.status === 403 || res.status === 409 ? "closed" : "failed");
    } catch {
      setSent("failed");
    }
  }

  const error = (field: ContactField, text: string) => (
    <small id={`${id}-${field}-error`} role="alert" className="block">
      {text}
    </small>
  );
  const described = (field: ContactField, hint?: string) => ({ "aria-invalid": problem(field) ? true : undefined, "aria-describedby": problem(field) ? `${id}-${field}-error` : hint });

  return (
    <section aria-labelledby={`${id}-form-title`} className="platform-page rounded-store border border-s-line p-5 sm:p-8">
      <h2 id={`${id}-form-title`} className="font-s-heading text-2xl font-semibold">
        {words.title}
      </h2>
      {sent === "done" ? (
        <div role="status" className="mt-4 space-y-3">
          <p className="font-semibold">{words.doneTitle}</p>
          <p className="text-s-muted">{words.doneText}</p>
          <button type="button" onClick={() => setSent("idle")}>
            {words.another}
          </button>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <p className="text-s-muted">{words.intro}</p>
          {!form.action && <p className="rounded-store bg-s-soft p-3 text-sm">{words.sample}</p>}
          <fieldset {...described("kind")}>
            <legend>{words.kindLabel}</legend>
            <div className="flex flex-wrap gap-x-6">
              {CONTACT_KINDS.map((kind) => (
                <label key={kind}>
                  <input type="radio" name={`${id}-kind`} value={kind} checked={input.kind === kind} onChange={set("kind")} /> {words.kinds[kind]}
                </label>
              ))}
            </div>
            {problem("kind") && error("kind", words.kindRequired)}
          </fieldset>
          <p>
            <label htmlFor={`${id}-body`}>{words.bodyLabel}</label>
            <textarea id={`${id}-body`} rows={5} maxLength={CONTACT_BOUNDS.body} value={input.body} onChange={set("body")} {...described("body")} />
            {problem("body") && error("body", words.bodyRequired)}
          </p>
          <p>
            <label htmlFor={`${id}-name`}>{words.nameLabel}</label>
            <input id={`${id}-name`} type="text" autoComplete="name" maxLength={CONTACT_BOUNDS.name} value={input.name} onChange={set("name")} />
          </p>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <p className="my-0">
              <label htmlFor={`${id}-email`}>{words.emailLabel}</label>
              <input id={`${id}-email`} type="email" dir="ltr" autoComplete="email" maxLength={CONTACT_BOUNDS.email} value={input.email} onChange={set("email")} {...described("email", `${id}-reach`)} />
              {problem("email") && error("email", problem("email")!.rule === "required" ? words.reachRequired : words.emailInvalid)}
            </p>
            <p className="my-0">
              <label htmlFor={`${id}-phone`}>{words.phoneLabel}</label>
              <input id={`${id}-phone`} type="tel" dir="ltr" autoComplete="tel" maxLength={CONTACT_BOUNDS.phone} value={input.phone} onChange={set("phone")} {...described("phone", `${id}-reach`)} />
              {problem("phone") && error("phone", words.phoneInvalid)}
            </p>
          </div>
          <small id={`${id}-reach`} className="block">
            {words.reachHint}
          </small>
          <p>
            <button type="submit" disabled={!form.action || sent === "sending"} aria-busy={sent === "sending" || undefined}>
              {words.send}
            </button>
          </p>
          {(sent === "failed" || sent === "tooMany" || sent === "closed") && (
            <p role="alert">{sent === "tooMany" ? words.tooMany : sent === "closed" ? words.closed : words.failed}</p>
          )}
        </form>
      )}
    </section>
  );
}
