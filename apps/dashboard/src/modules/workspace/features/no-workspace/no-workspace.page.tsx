import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/session";

/**
 * A signed-in user with no workspace to open: in no account, given none yet, or their accounts
 * are being deleted (members-and-workspaces.md; deleting-accounts-and-users.md).
 */
export function NoWorkspacePage({ me }: { me: Me }) {
  const { t, locale } = useT();
  const deleting = me.accounts.filter((a) => a.deletionScheduledFor);
  const list = (names: string[]) =>
    new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
  const day = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(iso));

  if (deleting.length > 0) {
    return (
      <section className="max-w-prose space-y-4">
        <h1 className="font-display text-2xl font-semibold">{t("workspace.deleting.title")}</h1>
        <ul className="space-y-3">
          {deleting.map((account) => (
            <li
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4"
            >
              <div>
                <p className="font-medium">{list(account.workspaceNames)}</p>
                <p className="text-sm text-muted-foreground">
                  {t("workspace.deleting.on", { date: day(account.deletionScheduledFor!) })}
                </p>
              </div>
              {account.role === "owner" && (
                <Button asChild variant="outline" size="sm">
                  <Link to="/accounts/$accountId/deletion" params={{ accountId: account.id }}>
                    {t("workspace.deleting.review")}
                  </Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="max-w-prose space-y-3">
      <h1 className="font-display text-2xl font-semibold">{t("workspace.none.title")}</h1>
      <p className="text-muted-foreground">{t("workspace.none.body")}</p>
      {!me.accounts.some((account) => account.role === "owner") && (
        <Button asChild>
          <Link to="/settings/profile" search={{ start: true }}>
            {t("workspace.none.start")}
          </Link>
        </Button>
      )}
    </section>
  );
}
