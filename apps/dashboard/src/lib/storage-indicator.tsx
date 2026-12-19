import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Button } from "@orvistra/ui/ui/button";
import { Progress } from "@orvistra/ui/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { Link } from "@tanstack/react-router";
import { HardDrive } from "lucide-react";
import { useT } from "./i18n";
import { storageUse } from "./limits";
import type { Me } from "./session";

/**
 * The account's file storage, in the top bar (files-and-storage.md): a bar of how full it is,
 * with the numbers as its name and in its tooltip. It opens the current workspace's files, where
 * space is given back. UI only.
 */
export function StorageIndicator({
  account,
  workspaceId,
}: {
  account: Me["accounts"][number];
  workspaceId: string;
}) {
  const { t, locale } = useT();
  const use = storageUse(account);
  const used = formatFileSize(use.usedBytes, locale);
  const label =
    use.limitBytes === null
      ? t("nav.storage.unlimited", { used })
      : t("nav.storage", { used, limit: formatFileSize(use.limitBytes, locale) });
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="sm" className={use.tone === "error" ? "text-error" : undefined}>
          <Link to="/w/$workspaceId/files" params={{ workspaceId }} aria-label={label}>
            <HardDrive aria-hidden />
            {use.limitBytes === null ? (
              <span className="hidden sm:inline">{used}</span>
            ) : (
              <Progress value={use.percent} tone={use.tone} className="hidden w-16 sm:block" aria-hidden />
            )}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <p>{label}</p>
        {use.leftBytes !== null && (
          <p>
            {use.leftBytes === 0
              ? t("nav.storage.full")
              : t("nav.storage.left", { left: formatFileSize(use.leftBytes, locale) })}
          </p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
