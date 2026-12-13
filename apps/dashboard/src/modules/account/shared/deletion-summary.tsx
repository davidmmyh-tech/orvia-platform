import { useT } from "@/lib/i18n";
import type { AccountDeletion } from "./account.service";

/**
 * What deleting the account deletes, from the API's preview: the dialog shows it before the
 * password, the deletion page after (deleting-accounts-and-users.md, Rules).
 */
export function DeletionSummary({ deletion }: { deletion: AccountDeletion }) {
  const { t, locale } = useT();
  const list = (names: string[]) =>
    new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(
    new Date(deletion.dueAt),
  );

  return (
    <div className="space-y-3 text-sm">
      <p>{t("account.summary.workspaces", { workspaces: list(deletion.workspaces) })}</p>
      {deletion.memberCount > 0 && (
        <p>{t("account.summary.members", { count: deletion.memberCount })}</p>
      )}
      <p>{t("account.summary.stops", { date })}</p>
      <p className="font-semibold">
        {deletion.userGoes ? t("account.summary.userGoes") : t("account.summary.userStays")}
      </p>
      {!deletion.userGoes && (
        <ul className="list-disc ps-5">
          {deletion.staysIn.map((a) => (
            <li key={a.id}>{list(a.workspaces)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
