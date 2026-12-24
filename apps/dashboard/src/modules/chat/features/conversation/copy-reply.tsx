import { Button } from "@orvistra/ui/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";

/** Copies a reply's text, from the row under it. It says "Copied" for a moment, then is itself again. */
export function CopyReply({ text }: { text: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const label = t(copied ? "chat.copied" : "chat.copy");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground"
          aria-label={label}
          onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => undefined)}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
