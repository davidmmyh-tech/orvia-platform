import { Button } from "@orvistra/ui/ui/button";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { useT } from "@/lib/i18n";
import { RICH_TEXT_CLASS, RichText } from "@/lib/rich-text";

/** A draft shorter than this is shown whole: there is nothing worth folding. */
const FOLD_FROM = 600;

/**
 * A draft's text, kept out of the way until it is wanted (plan-and-tasks.md, Reviewing a draft).
 * `behind`: the text is secondary (a set's descriptions, a draft already shown as its posts), so
 * it is closed under that label. Without it, a long text shows its start and opens in place. UI only.
 */
export function DraftText({ text, behind }: { text: string; behind?: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  const long = text.length > FOLD_FROM;
  if (behind)
    return (
      <div className="space-y-2">
        <Button variant="ghost" size="sm" className="-ms-2" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <ChevronDown aria-hidden className={open ? "rotate-180" : ""} />
          {behind}
        </Button>
        {open && (
          <div id={id} dir="auto" className={RICH_TEXT_CLASS}>
            <RichText>{text}</RichText>
          </div>
        )}
      </div>
    );
  return (
    <div className="space-y-1">
      <div id={id} dir="auto" className={`${RICH_TEXT_CLASS} ${long && !open ? "relative max-h-48 overflow-hidden" : ""}`}>
        <RichText>{text}</RichText>
        {long && !open && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-background to-transparent" />}
      </div>
      {long && (
        <Button variant="ghost" size="sm" className="-ms-2" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <ChevronDown aria-hidden className={open ? "rotate-180" : ""} />
          {t(open ? "team.work.text.less" : "team.work.text.all")}
        </Button>
      )}
    </div>
  );
}
