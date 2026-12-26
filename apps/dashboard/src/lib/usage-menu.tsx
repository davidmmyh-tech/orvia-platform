import { formatNumber } from "@orvistra/content";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Button } from "@orvistra/ui/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@orvistra/ui/ui/popover";
import { Progress } from "@orvistra/ui/ui/progress";
import { Link } from "@tanstack/react-router";
import { CircleDot, HardDrive, Sparkles } from "lucide-react";
import { CreditsHelp } from "./credits-help";
import { useT } from "./i18n";
import { creditsLeft, storageUse } from "./limits";
import { AskOwner, ChoosePlan } from "./plan-banner";
import type { Me } from "./session";

type Account = Me["accounts"][number];

/**
 * The account's plan and what it has left, as one item of the top bar (decided 2026-12-23: the bar
 * had a chip, a credits link and a storage bar side by side). It shows the AI credits left, "Free"
 * on an account with no plan, and a dot when something needs the person: no credits, storage
 * nearly full, a plan that ended. It opens a panel with the plan (billing/free-account.md), the
 * credits (add-ons-and-credits.md) and the storage (files-and-storage.md), each with its way on.
 * UI only.
 */
export function UsageMenu({ account, workspaceId, showPlan, showStorage }: { account: Account; workspaceId: string | null; showPlan: boolean; showStorage: boolean }) {
  const { t, locale } = useT();
  const n = (value: number) => formatNumber(value, locale);
  const left = creditsLeft(account);
  const storage = storageUse(account);
  const free = account.plan === "none" && !account.deletionScheduledFor;
  const planShown = free && showPlan;
  const storageShown = showStorage && workspaceId !== null;
  const attention = left === 0 || (storageShown && storage.tone !== "default") || (planShown && account.planEnded);
  const credits = left === null ? t("nav.credits.unlimited") : t("nav.credits", { count: n(left) });
  const label = [credits, planShown ? t(account.planEnded ? "billing.status.ended" : "billing.status.free") : null, attention ? t("nav.usage.attention") : null].filter(Boolean).join(". ");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={label} className="relative">
          <Sparkles aria-hidden />
          <span className={left === 0 ? "font-semibold text-error tabular-nums" : "tabular-nums"}>{left === null ? "∞" : n(left)}</span>
          {planShown && (
            <span className="hidden rounded-full bg-subtle px-2 py-0.5 text-[12px] font-semibold text-muted-foreground sm:inline">
              {t(account.planEnded ? "nav.usage.ended" : "nav.usage.free")}
            </span>
          )}
          {attention && <span aria-hidden className="absolute end-1 top-1 size-2 rounded-full bg-error" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 divide-y p-0 text-sm">
        {planShown && (
          <section aria-label={t(account.planEnded ? "billing.status.ended" : "billing.status.free")} className="space-y-3 p-4">
            <p className="flex items-center gap-2 font-semibold">
              <CircleDot aria-hidden className={account.planEnded ? "size-4 text-error" : "size-4 text-muted-foreground"} />
              {t(account.planEnded ? "billing.status.ended" : "billing.status.free")}
            </p>
            <p className="text-muted-foreground">{t(account.planEnded ? "billing.banner.ended" : "billing.banner.free")}</p>
            {account.role === "owner" ? <ChoosePlan accountId={account.id} /> : <AskOwner accountId={account.id} />}
          </section>
        )}
        <Credits account={account} left={left} text={credits} help={!planShown} />
        {storageShown && <Storage use={storage} workspaceId={workspaceId} />}
      </PopoverContent>
    </Popover>
  );
}

/** The credits left and how they split; when they are low, the ways to more (`help`; on an account with no plan the part above has them), else billing for those who run it. */
function Credits({ account, left, text, help }: { account: Account; left: number | null; text: string; help: boolean }) {
  const { t, locale } = useT();
  const n = (value: number) => formatNumber(value, locale);
  const manages = account.role === "owner" || account.role === "admin";
  return (
    <section aria-label={t("nav.usage.credits")} className="space-y-2 p-4">
      <p className={left === 0 ? "flex items-center gap-2 font-semibold text-error" : "flex items-center gap-2 font-semibold"}>
        <Sparkles aria-hidden className="size-4" />
        {text}
      </p>
      {left !== null && (
        <p className="text-muted-foreground">
          {t("nav.credits.split", { monthly: n(account.usage.credits.monthly), packs: n(account.usage.credits.packs) })}. {t("nav.credits.perAction")}.
        </p>
      )}
      {help && account.usage.credits.low ? (
        <CreditsHelp account={account} />
      ) : (
        manages && (
          <Button asChild size="sm" variant="outline">
            <Link to="/accounts/$accountId/billing" params={{ accountId: account.id }}>
              {t("nav.billing")}
            </Link>
          </Button>
        )
      )}
    </section>
  );
}

/** How full the account's storage is, with the workspace's files, where space is given back. */
function Storage({ use, workspaceId }: { use: ReturnType<typeof storageUse>; workspaceId: string }) {
  const { t, locale } = useT();
  const used = formatFileSize(use.usedBytes, locale);
  const label = use.limitBytes === null ? t("nav.storage.unlimited", { used }) : t("nav.storage", { used, limit: formatFileSize(use.limitBytes, locale) });
  return (
    <section aria-label={t("nav.usage.storage")} className="space-y-2 p-4">
      <p className={use.tone === "error" ? "flex items-center gap-2 font-semibold text-error" : "flex items-center gap-2 font-semibold"}>
        <HardDrive aria-hidden className="size-4" />
        {label}
      </p>
      {use.limitBytes !== null && <Progress value={use.percent} tone={use.tone} aria-hidden />}
      {use.leftBytes !== null && (
        <p className="text-muted-foreground">{use.leftBytes === 0 ? t("nav.storage.full") : t("nav.storage.left", { left: formatFileSize(use.leftBytes, locale) })}</p>
      )}
      <Button asChild size="sm" variant="outline">
        <Link to="/w/$workspaceId/files" params={{ workspaceId }}>
          {t("nav.usage.files")}
        </Link>
      </Button>
    </section>
  );
}
