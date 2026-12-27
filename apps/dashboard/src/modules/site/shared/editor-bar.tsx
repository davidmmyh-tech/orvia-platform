import { Button } from "@orvistra/ui/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { cn } from "@orvistra/ui/lib/utils";
import { ArrowLeft, ExternalLink, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

/** The parts of the one bar both editors have (sites/editor.md, "The screen"; sites/custom-pages.md, "The editor"). UI only. */

/** The panel beside the page, shown or hidden. */
export interface EditorPanel {
  id: string;
  open: boolean;
  onToggle: () => void;
}

/** A control of the bar that is an icon, with its name on hover. Give the control itself the name as well. */
export function IconHint({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Hides or shows the panel. `inWords`: on a small screen its name is written, where the panel and the page take turns. */
export function PanelToggle({
  panel,
  label,
  inWords = false,
}: {
  panel: EditorPanel;
  label: string;
  inWords?: boolean;
}) {
  const Icon = panel.open ? PanelLeftClose : PanelLeftOpen;
  return (
    <IconHint label={label}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={inWords ? "lg:w-9 lg:px-0" : "w-9 px-0"}
        aria-expanded={panel.open}
        aria-controls={panel.id}
        onClick={panel.onToggle}
      >
        <Icon aria-hidden className="size-[18px] rtl:rotate-180" />
        <span className={cn(inWords ? "lg:sr-only" : "sr-only")}>{label}</span>
      </Button>
    </IconHint>
  );
}

/** The page in a tab of its own. */
export function OpenPreview({
  href,
  label,
  onOpen,
}: {
  href: string;
  label: string;
  onOpen?: () => void;
}) {
  return (
    <IconHint label={label}>
      <Button asChild variant="ghost" size="icon-sm">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          onClick={onOpen}
        >
          <ExternalLink aria-hidden className="size-[18px] rtl:-scale-x-100" />
        </a>
      </Button>
    </IconHint>
  );
}

/** The way out of an editor: an icon in its bar (`compact`), in words where there is no bar. The link is the router's, so it is given. */
export function EditorBack({
  label,
  compact,
  link,
}: {
  label: string;
  compact: boolean;
  link: (content: ReactNode, name?: string) => ReactElement;
}) {
  const arrow = <ArrowLeft aria-hidden className="size-[18px] rtl:rotate-180" />;
  if (compact)
    return (
      <IconHint label={label}>
        <Button asChild variant="ghost" size="icon-sm">
          {link(arrow, label)}
        </Button>
      </IconHint>
    );
  return (
    <Button asChild variant="ghost" size="sm">
      {link(
        <>
          {arrow}
          {label}
        </>,
      )}
    </Button>
  );
}
