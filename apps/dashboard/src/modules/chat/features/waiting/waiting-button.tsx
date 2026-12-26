import { Button } from "@orvistra/ui/ui/button";
import { Inbox } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useWaiting } from "../../shared/use-waiting";
import { WaitingDialog } from "./waiting.dialog";

/**
 * "What's waiting for me", above the message box (ai-and-chat.md): how many things wait for the
 * person in the whole workspace, and the list of them. No message is sent and no model is asked.
 * Nothing when nothing waits, so the chat stays the page's one question; when the count did not
 * load the button stays, and the list says so.
 */
export function WaitingButton({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const waiting = useWaiting(workspaceId);
  const [open, setOpen] = useState(false);
  const count = waiting.data?.length ?? 0;
  const some = count > 0 || waiting.isError;
  const show = () => {
    setOpen(true);
    // The Web designer's work is on no list the shell reads: what ended meanwhile is found now.
    void waiting.refetch();
  };
  if (!some && !open) return null;
  return (
    <>
      {some && (
        <Button variant="outline" size="sm" className="rounded-full" aria-label={count > 0 ? t("chat.waiting.named", { count: new Intl.NumberFormat(locale).format(count) }) : undefined} onClick={show}>
          <Inbox aria-hidden />
          {t("chat.waiting.title")}
          {count > 0 && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground tabular-nums">{new Intl.NumberFormat(locale).format(count)}</span>
          )}
        </Button>
      )}
      {open && <WaitingDialog workspaceId={workspaceId} waiting={waiting} onClose={() => setOpen(false)} />}
    </>
  );
}
