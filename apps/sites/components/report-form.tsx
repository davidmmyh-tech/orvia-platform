"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { REPORT_NOTE_MAX, REPORT_REASONS, type ReportProblem, type ReportReason, reportBody, reportProblems } from "@/lib/report-rules";

/** The form's text, in the store's language: the page reads the catalog and hands it over. */
export interface ReportFormText {
  reasonLabel: string;
  reasons: Record<ReportReason, string>;
  reasonRequired: string;
  noteLabel: string;
  noteHint: string;
  emailLabel: string;
  emailHint: string;
  emailInvalid: string;
  send: string;
  doneTitle: string;
  doneText: string;
  failed: string;
  tooMany: string;
  back: string;
}

type Sent = "idle" | "sending" | "done" | "failed" | "tooMany";

/**
 * The report form (docs/features/sites/abuse-controls.md). It talks only to its own host
 * (`/api/reports`); the sites app sends the report on. Every state shows: what is wrong with a
 * field under it, sending, sent, refused for too many, and failed with what was typed kept.
 */
export function ReportForm({ text }: { text: ReportFormText }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [email, setEmail] = useState("");
  const [problems, setProblems] = useState<ReportProblem[]>([]);
  const [sent, setSent] = useState<Sent>("idle");

  const has = (field: ReportProblem["field"]) => problems.some((problem) => problem.field === field);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sent === "sending") return;
    const input = { reason, note, email };
    const found = reportProblems(input);
    setProblems(found);
    if (found.length > 0) return;
    setSent("sending");
    try {
      const res = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(reportBody(input)) });
      setSent(res.ok ? "done" : res.status === 429 ? "tooMany" : "failed");
    } catch {
      setSent("failed");
    }
  }

  if (sent === "done")
    return (
      <div role="status">
        <h2>{text.doneTitle}</h2>
        <p>{text.doneText}</p>
        <p>
          <Link href="/">{text.back}</Link>
        </p>
      </div>
    );

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <fieldset aria-describedby={has("reason") ? "report-reason-error" : undefined}>
        <legend>{text.reasonLabel}</legend>
        {REPORT_REASONS.map((value) => (
          <p key={value}>
            <label>
              <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} /> {text.reasons[value]}
            </label>
          </p>
        ))}
        {has("reason") && (
          <p id="report-reason-error" role="alert">
            {text.reasonRequired}
          </p>
        )}
      </fieldset>
      <p>
        <label htmlFor="report-note">{text.noteLabel}</label>
        <br />
        <textarea id="report-note" name="note" rows={5} maxLength={REPORT_NOTE_MAX} value={note} onChange={(event) => setNote(event.target.value)} aria-describedby="report-note-hint" />
        <br />
        <small id="report-note-hint">{text.noteHint}</small>
      </p>
      <p>
        <label htmlFor="report-email">{text.emailLabel}</label>
        <br />
        <input id="report-email" name="email" type="email" dir="ltr" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={has("email")} aria-describedby="report-email-hint" />
        <br />
        {/* The error takes the hint's place, so nothing below moves. */}
        <small id="report-email-hint" role={has("email") ? "alert" : undefined}>
          {has("email") ? text.emailInvalid : text.emailHint}
        </small>
      </p>
      {(sent === "failed" || sent === "tooMany") && <p role="alert">{sent === "tooMany" ? text.tooMany : text.failed}</p>}
      <p>
        <button type="submit" disabled={sent === "sending"} aria-busy={sent === "sending"}>
          {text.send}
        </button>{" "}
        <Link href="/">{text.back}</Link>
      </p>
    </form>
  );
}
