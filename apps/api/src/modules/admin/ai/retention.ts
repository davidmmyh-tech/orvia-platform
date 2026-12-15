/** Retention rules of staff's AI module (data-retention.md): the AI settings row is kept. */
import { keep, moduleRules } from "@/infra/retention/retention-rule";

export const adminAiRules = moduleRules("admin-ai", [
  keep({ id: "ai.setting", model: "AiSetting", personalData: false, description: "The AI cost settings: one current row.", reason: "A setting with a single current row; the credit ledger keeps the rate each call was charged at. There is nothing to age out.", reviewBy: "2027-12-01" }),
]);
