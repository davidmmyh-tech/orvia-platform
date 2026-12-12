import { ApiProperty } from "@nestjs/swagger";
import { IsDefined, IsString, MaxLength, MinLength, ValidateIf } from "class-validator";

/**
 * The lost owner recovery questionnaire (admin-views-bounces-and-recovery.md, Questions), in the
 * order the form asks it. Fixed questions; the system never judges an answer, staff read them.
 * Each answer is text, or null for "I don't remember".
 */
export const RECOVERY_QUESTIONS = [
  // Account
  "businessName",
  "signUpDate",
  "billingCountry",
  "billingCurrency",
  "subscription",
  // Workspaces
  "workspaceCount",
  "workspaceNames",
  "workspaceBrands",
  // Team
  "memberCount",
  "memberNames",
  "pendingInvites",
  "lastInvited",
  // Payments
  "lastPayment",
  "card",
  "lastInvoice",
  // Last actions on the account
  "lastSignIn",
  "lastWorkspaceChange",
  "lastInviteSent",
  "lastMemberChange",
  "lastExport",
  "lastBillingChange",
] as const;

export type RecoveryQuestion = (typeof RECOVERY_QUESTIONS)[number];
export type RecoveryAnswers = Record<RecoveryQuestion, string | null>;

export const MAX_ANSWER_LENGTH = 500;

const describe: Record<RecoveryQuestion, string> = {
  businessName: "The account's business name (its first workspace).",
  signUpDate: "When they signed up (month and year).",
  billingCountry: "The billing country.",
  billingCurrency: "The billing currency.",
  subscription: "Subscription status and renewal date.",
  workspaceCount: "How many workspaces.",
  workspaceNames: "Each workspace's name.",
  workspaceBrands: "Each workspace's brand name and language.",
  memberCount: "How many people are in the account.",
  memberNames: "Their names.",
  pendingInvites: "How many invites are waiting.",
  lastInvited: "The name of the last person invited.",
  lastPayment: "Last payment date and amount.",
  card: "Card brand and last four digits.",
  lastInvoice: "Last invoice number.",
  lastSignIn: "Last sign-in date.",
  lastWorkspaceChange: "Last workspace created or renamed (name and date).",
  lastInviteSent: "Last invite sent (to whom).",
  lastMemberChange: "Last member removed or role changed.",
  lastExport: "Last data export.",
  lastBillingChange: "Last change to billing details.",
};

/** One answer: present, and either text or null ("I don't remember"). */
const Answer = (question: RecoveryQuestion) => (target: object, key: string) => {
  ApiProperty({ type: String, nullable: true, description: `${describe[question]} Null: "I don't remember".`, example: "Test Business 1", minLength: 1, maxLength: MAX_ANSWER_LENGTH })(target, key);
  IsDefined()(target, key);
  ValidateIf((_: unknown, value: unknown) => value !== null)(target, key);
  IsString()(target, key);
  MinLength(1)(target, key);
  MaxLength(MAX_ANSWER_LENGTH)(target, key);
};

/** Every question, answered. Kept as written. */
export class RecoveryAnswersDto implements RecoveryAnswers {
  @Answer("businessName") businessName: string | null;
  @Answer("signUpDate") signUpDate: string | null;
  @Answer("billingCountry") billingCountry: string | null;
  @Answer("billingCurrency") billingCurrency: string | null;
  @Answer("subscription") subscription: string | null;
  @Answer("workspaceCount") workspaceCount: string | null;
  @Answer("workspaceNames") workspaceNames: string | null;
  @Answer("workspaceBrands") workspaceBrands: string | null;
  @Answer("memberCount") memberCount: string | null;
  @Answer("memberNames") memberNames: string | null;
  @Answer("pendingInvites") pendingInvites: string | null;
  @Answer("lastInvited") lastInvited: string | null;
  @Answer("lastPayment") lastPayment: string | null;
  @Answer("card") card: string | null;
  @Answer("lastInvoice") lastInvoice: string | null;
  @Answer("lastSignIn") lastSignIn: string | null;
  @Answer("lastWorkspaceChange") lastWorkspaceChange: string | null;
  @Answer("lastInviteSent") lastInviteSent: string | null;
  @Answer("lastMemberChange") lastMemberChange: string | null;
  @Answer("lastExport") lastExport: string | null;
  @Answer("lastBillingChange") lastBillingChange: string | null;
}

/** Only the known questions, from a stored row (a later question added reads as null). */
export const answersOf = (value: unknown): RecoveryAnswers => {
  const stored = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(RECOVERY_QUESTIONS.map((key) => [key, typeof stored[key] === "string" ? stored[key] : null])) as RecoveryAnswers;
};
