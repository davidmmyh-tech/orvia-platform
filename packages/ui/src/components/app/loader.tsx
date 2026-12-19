import { LogoTile } from "@orvistra/brand";
import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { cn } from "../../lib/utils";

type LoaderProps = {
  /** What is loading, read by screen readers and shown under the mark. Defaults to "Loading…". */
  label?: string;
  /** Show the label under the mark (default), or only to screen readers. */
  showLabel?: boolean;
  /** The tile's side in px: 32 inside a panel, 44 for a page (the identity's header and sign-in sizes), 20 in a line. */
  size?: number;
  /** In a line of text: a small mark, then the label beside it (the team thinking before it writes). */
  inline?: boolean;
  className?: string;
};

/**
 * Something is loading: the Orvistra tile, its ring (your team) drawing in and out while the dot
 * (the conductor) pulses. The mark never rotates or changes color (identity rules). With reduced
 * motion it stands still. For tables, use TableLoadingRows; for buttons, Button's loading.
 */
export function Loader({ label, showLabel = true, size, inline = false, className }: LoaderProps) {
  const { t } = useI18n<SharedKey>();
  const text = label ?? t("common.loading");
  return (
    <div role="status" aria-live="polite" className={cn("flex items-center", inline ? "gap-2" : "flex-col gap-3", className)}>
      <LogoTile
        size={size ?? (inline ? 20 : 32)}
        decorative
        ringClassName="animate-ring-draw motion-reduce:animate-none"
        dotClassName="animate-dot-pulse motion-reduce:animate-none"
      />
      <span className={showLabel ? "text-sm text-muted-foreground" : "sr-only"}>{text}</span>
    </div>
  );
}

/** A page's first load: the loader in the middle of the page's area. */
export function PageLoader({ label, className }: Pick<LoaderProps, "label" | "className">) {
  return <Loader label={label} size={44} className={cn("min-h-[50vh] justify-center", className)} />;
}
