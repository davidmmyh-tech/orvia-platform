import { expire, moduleRules } from "@/infra/retention/retention-rule";

/** Account exports (docs/features/customer-accounts/deleting-accounts-and-users.md, Export). */
export const exportsRules = moduleRules("exports", [
  expire({
    id: "exports.exports",
    model: "AccountExport",
    personalData: true,
    field: "expiresAt",
    description:
      "An account's export (a ZIP of its data and files) is deleted 7 days after it is ready, when its owner asks for a new one, or with the account. Its ZIP is removed from storage within minutes of its row. An export that failed stays, with no ZIP, until the owner asks again.",
  }),
]);
