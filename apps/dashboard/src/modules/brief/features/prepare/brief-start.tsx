import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { BriefDraft } from "../../shared/brief.service";
import { ShortcutForm } from "./shortcut.form";
import { useShortcut } from "./use-brief";

/**
 * "Tell us about your business": one box, on the page. On an empty brief it is all there is: your
 * team fills the brief from it, and the person then reads each part and changes or adds what they
 * like ("Fill it in yourself" opens the sections empty instead). After, it is one quiet row above
 * the sections, which opens the same box, with what was typed, to change the description and
 * fill again. UI only; see useShortcut.
 */
export function BriefStart({
  workspaceId,
  started,
  disabled,
  onDraft,
  onByHand,
}: {
  workspaceId: string;
  /** The brief has something in it, or the sections are shown: filling is filling again. */
  started: boolean;
  /** Something on the page is open. */
  disabled: boolean;
  onDraft: (draft: BriefDraft) => void;
  onByHand: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const shortcut = useShortcut(
    workspaceId,
    (draft) => {
      setOpen(false);
      onDraft(draft);
    },
    started,
  );

  if (started && !open && !shortcut.pending)
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-semibold">{t("brief.shortcut.title")}</h2>
            <p className="text-[13px] text-muted-foreground">{t("brief.shortcut.body")}</p>
          </div>
          <Button type="button" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
            {t("brief.shortcut.open")}
          </Button>
        </CardContent>
      </Card>
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">{t("brief.shortcut.title")}</h2>
        </CardTitle>
        <CardDescription>{t(started ? "brief.shortcut.body.open" : "brief.start.body")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ShortcutForm
          shortcut={shortcut}
          disabled={disabled}
          secondary={
            <Button type="button" variant="ghost" disabled={shortcut.pending} onClick={started ? () => setOpen(false) : onByHand}>
              {t(started ? "brief.cancel" : "brief.start.byHand")}
            </Button>
          }
        />
      </CardContent>
    </Card>
  );
}
