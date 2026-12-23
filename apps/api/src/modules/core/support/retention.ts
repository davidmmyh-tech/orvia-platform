/** How long support conversations are kept (support-chat.md): 90 days after closing, lines and pictures going with them; hours kept for good. */
import { age, keep, moduleRules, withParent } from "@/infra/retention/retention-rule";
import { SUPPORT_KEEP_DAYS } from "./domain/support-rules";

export const supportRules = moduleRules("support", [
  age({
    id: "support.conversations",
    model: "SupportConversation",
    personalData: true,
    field: "closedAt",
    days: SUPPORT_KEEP_DAYS,
    where: { status: "closed" },
    description: "A support conversation (what the user and staff wrote, where the user was) is deleted 90 days after it closed, and at once with the user or the account. One still open is kept: the worker closes it 7 days after it last waited on the user.",
  }),
  withParent({ id: "support.lines", model: "SupportLine", parent: "SupportConversation", personalData: true, description: "A conversation's lines and notes, and their pictures, are deleted with it." }),
  keep({ id: "support.hours", model: "SupportHours", personalData: false, description: "The hours support answers, and which staff member last set them.", reason: "One row: the hours support answers, set by staff.", reviewBy: "2027-12-22" }),
]);
