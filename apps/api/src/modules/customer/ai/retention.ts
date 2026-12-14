import { age, keep, moduleRules } from "../../../infra/retention/retention-rule";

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
  age({
    id: "ai.calls",
    model: "AiCall",
    personalData: true,
    field: "createdAt",
    days: 730,
    description: "The record of an AI call (its cost, tokens, model and account; never what was asked or written) is deleted 2 years after it. The account is cleared from it when the account is deleted.",
  }),
]);
