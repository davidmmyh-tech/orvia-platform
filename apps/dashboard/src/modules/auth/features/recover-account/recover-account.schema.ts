/**
 * The recover-account form's rules, a section at a time (admin-views-bounces-and-recovery.md). Mirrors
 * the API's request body. Pure.
 */
import { z } from "zod";
import { email, personName } from "@/lib/form/fields";
import type { Locale, RecoveryAnswers, RecoveryRequestBody } from "../../shared/auth.service";

export type QuestionKey = keyof RecoveryAnswers;

/** Every question, in the API's order (a missing one is a type error here). */
const QUESTION_ORDER = {
  businessName: 0,
  signUpDate: 1,
  billingCountry: 2,
  billingCurrency: 3,
  subscription: 4,
  workspaceCount: 5,
  workspaceNames: 6,
  workspaceBrands: 7,
  memberCount: 8,
  memberNames: 9,
  pendingInvites: 10,
  lastInvited: 11,
  lastPayment: 12,
  card: 13,
  lastInvoice: 14,
  lastSignIn: 15,
  lastWorkspaceChange: 16,
  lastInviteSent: 17,
  lastMemberChange: 18,
  lastExport: 19,
  lastBillingChange: 20,
} satisfies Record<QuestionKey, number>;

export const QUESTIONS = Object.keys(QUESTION_ORDER) as QuestionKey[];

/** The form's sections, opened one at a time. `you` holds the person's own details. */
export const SECTIONS = [
  { id: "you", fields: ["name", "newEmail", "oldEmail"] },
  {
    id: "business",
    questions: ["businessName", "signUpDate", "billingCountry", "billingCurrency", "subscription"],
  },
  { id: "workspaces", questions: ["workspaceCount", "workspaceNames", "workspaceBrands"] },
  { id: "team", questions: ["memberCount", "memberNames", "pendingInvites", "lastInvited"] },
  { id: "billing", questions: ["lastPayment", "card", "lastInvoice"] },
  {
    id: "recent",
    questions: [
      "lastSignIn",
      "lastWorkspaceChange",
      "lastInviteSent",
      "lastMemberChange",
      "lastExport",
      "lastBillingChange",
    ],
  },
] as const satisfies readonly {
  id: string;
  fields?: readonly string[];
  questions?: readonly QuestionKey[];
}[];

export type SectionId = (typeof SECTIONS)[number]["id"];

export const MAX_ANSWER_LENGTH = 500;

/** One answer: free text, or "I don't remember". The system never judges it; staff read it. */
const answer = z.object({ text: z.string(), unknown: z.boolean() }).superRefine((value, ctx) => {
  if (value.unknown) return;
  const text = value.text.trim();
  if (!text) ctx.addIssue({ code: "custom", path: ["text"], message: "validation.required" });
  else if (text.length > MAX_ANSWER_LENGTH)
    ctx.addIssue({ code: "custom", path: ["text"], message: "validation.tooLong" });
});

export const recoverAccountSchema = z.object({
  name: personName,
  newEmail: email,
  /** Empty: they don't remember it. */
  oldEmail: z.union([z.literal(""), email]),
  answers: z.object(
    Object.fromEntries(QUESTIONS.map((key) => [key, answer])) as Record<QuestionKey, typeof answer>,
  ),
});

export type RecoverAccountValues = z.infer<typeof recoverAccountSchema>;

export const recoverAccountDefaults: RecoverAccountValues = {
  name: "",
  newEmail: "",
  oldEmail: "",
  answers: Object.fromEntries(
    QUESTIONS.map((key) => [key, { text: "", unknown: false }]),
  ) as RecoverAccountValues["answers"],
};

/** The fields a section validates on Done, as form paths. */
export function sectionPaths(id: SectionId): string[] {
  const section = SECTIONS.find((s) => s.id === id)!;
  return "fields" in section
    ? [...section.fields]
    : section.questions.map((key) => `answers.${key}`);
}

/** How many of a section's questions have an answer or "I don't remember". */
export function answeredCount(
  values: RecoverAccountValues,
  id: SectionId,
): { count: number; total: number } {
  const section = SECTIONS.find((s) => s.id === id)!;
  if ("fields" in section)
    return { count: [values.name, values.newEmail].filter((v) => v.trim()).length, total: 2 };
  const count = section.questions.filter(
    (key) => values.answers[key].unknown || values.answers[key].text.trim(),
  ).length;
  return { count, total: section.questions.length };
}

/** The API body: "I don't remember" is null; the page's language goes with it, for the emails. */
export function toRecoveryBody(values: RecoverAccountValues, locale: Locale): RecoveryRequestBody {
  const answers = Object.fromEntries(
    QUESTIONS.map((key) => [
      key,
      values.answers[key].unknown ? null : values.answers[key].text.trim(),
    ]),
  ) as RecoveryAnswers;
  return {
    name: values.name,
    newEmail: values.newEmail,
    oldEmail: values.oldEmail || null,
    locale,
    answers,
  };
}
