import { StatCard } from "@orvia/ui/app/stat-card";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent } from "@orvia/ui/ui/card";
import { Link } from "@tanstack/react-router";
import { ApiError } from "./api";
import { type MessageKey, useT } from "./i18n";
import type { Me } from "./session";
import { useAskOwner } from "./use-ask-owner";

type Account = Me["accounts"][number];

/** The work pages (a workspace, approvals): read-only while the account has no plan. */
export function isWorkPage(pathname: string): boolean {
  return pathname === "/" || pathname.startsWith("/w/") || pathname.startsWith("/approvals");
}

/**
 * Above the work pages of an account with no plan (trial-and-limits.md, With no plan): what ended,
 * that the work is safe and still readable, and the way out. The owner sees what the team has and
 * goes to the plans; others ask the owner. UI only.
 */
export function PlanEnded({ account }: { account: Account }) {
  const { t } = useT();
  const title: MessageKey =
    account.planEnded === "trial"
      ? "planEnded.title.trial"
      : account.planEnded === "subscription"
        ? "planEnded.title.subscription"
        : "planEnded.title.none";
  const used = (feature: "users" | "workspaces") =>
    account.usage.features.find((f) => f.feature === feature)?.used ?? 0;
  return (
    <Card className="mb-6">
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold">{t(title)}</h2>
          <p className="max-w-prose text-muted-foreground">{t("planEnded.body")}</p>
        </div>
        {account.role === "owner" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard label={t("planEnded.people")} value={String(used("users"))} />
              <StatCard label={t("planEnded.workspaces")} value={String(used("workspaces"))} />
            </div>
            <Button asChild>
              <Link to="/accounts/$accountId/billing/plans" params={{ accountId: account.id }}>
                {t("planEnded.choose")}
              </Link>
            </Button>
          </>
        ) : (
          <AskOwner accountId={account.id} />
        )}
      </CardContent>
    </Card>
  );
}

function AskOwner({ accountId }: { accountId: string }) {
  const { t } = useT();
  const { ask, pending, done, already, error } = useAskOwner(accountId);
  if (done || already) {
    return (
      <p role="status" className="font-semibold">
        {t(done ? "planEnded.asked" : "planEnded.alreadyAsked")}
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <p>{t("planEnded.ownerChooses")}</p>
      <Button onClick={ask} disabled={pending}>
        {t("planEnded.ask")}
      </Button>
      {error && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {t(
            error instanceof ApiError
              ? (`error.${error.errorCode}` as MessageKey)
              : "error.service_unavailable",
          )}
        </p>
      )}
    </div>
  );
}
