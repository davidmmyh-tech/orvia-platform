import { age, anonymise, keep, moduleRules, withParent } from "@/infra/retention/retention-rule";

/** The gate's own numbers (docs/features/ai-and-chat.md, The gate). Chat's rules come with plan 08's chat part. */
export const aiRules = moduleRules("ai", [
  keep({
    id: "ai.daily_spend",
    model: "AiDailySpend",
    personalData: false,
    description: "What AI cost Orvia each day, all accounts together: one row per day.",
    reason: "A total per day with no account and no text, used to check the provider's invoices against what Orvia counted. One small row a day.",
    reviewBy: "2027-12-01",
  }),
  keep({
    id: "ai.account_balance",
    model: "AiAccountBalance",
    personalData: false,
    description: "The last balance read from the AI provider: one row per provider.",
    reason: "A single current row per provider, replaced at every reading. There is nothing to age out.",
    reviewBy: "2027-12-01",
  }),
  keep({
    id: "ai.model_rates",
    model: "AiModelRate",
    personalData: false,
    description: "The published prices of each AI model used: one row per model.",
    reason: "A single current row per model, replaced at every reading. Public prices, nothing of a customer.",
    reviewBy: "2027-12-01",
  }),
  keep({
    id: "ai.media_models",
    model: "AiMediaModel",
    personalData: false,
    description: "The published prices of each AI media model used, and what it accepts: one row per model.",
    reason: "A single current row per model, replaced at every reading. Public prices, nothing of a customer.",
    reviewBy: "2027-12-01",
  }),
  age({
    id: "ai.calls",
    model: "AiCall",
    personalData: true,
    field: "createdAt",
    days: 730,
    description: "The record of an AI call (its cost, tokens, model and account; never what was asked or written) is deleted 2 years after it. The account is cleared from it when the account is deleted.",
  }),
  anonymise({
    id: "ai.feedback_notes",
    model: "OutputFeedback",
    personalData: true,
    fields: ["notes"],
    trigger: { type: "age", field: "createdAt", days: 365 },
    description: "The notes a person wrote on a report are removed 12 months after the feedback was given. The rating, the reason and the model stay, as counts.",
  }),
  withParent({
    id: "ai.chat_message_files",
    model: "ChatMessageFile",
    parent: "ChatMessage",
    personalData: false,
    description: "Which files a chat message was sent with (ids only) goes with the message. When a file is deleted, the pointer stays without it.",
  }),
  withParent({
    id: "ai.feedback",
    model: "OutputFeedback",
    parent: "Workspace",
    personalData: true,
    description: "Feedback on a workspace's outputs is deleted with the workspace. When the person who gave it is deleted, the item stays without them.",
  }),
]);
