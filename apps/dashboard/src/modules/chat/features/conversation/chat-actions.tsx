import { errorKeyOf } from "@orvistra/api-client/form";
import { Field } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@orvistra/ui/ui/dropdown-menu";
import { Input } from "@orvistra/ui/ui/input";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useT } from "@/lib/i18n";
import type { ChatSummary } from "../../shared/chat.service";
import type { useChats } from "./use-chats";

/** The API's bound on a chat's name (`CHAT_TITLE_MAX`, RenameChatDto). */
const TITLE_MAX = 80;

/** Renaming or deleting one chat, from its row in the list. UI only; see useChats. */
export function ChatActions({ chat, chats, onDeleted }: { chat: ChatSummary; chats: ReturnType<typeof useChats>; onDeleted: () => void }) {
  const { t } = useT();
  const [open, setOpen] = useState<"rename" | "delete" | null>(null);
  const [title, setTitle] = useState(chat.title);
  const busy = chats.rename.isPending || chats.remove.isPending;
  const close = (next: boolean) => {
    if (next || busy) return;
    setOpen(null);
    chats.rename.reset();
    chats.remove.reset();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = title.replace(/\s+/g, " ").trim();
    if (!name) return;
    chats.rename.mutate({ id: chat.id, title: name }, { onSuccess: () => setOpen(null) });
  };
  const error = open === "rename" ? chats.rename.error : chats.remove.error;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t("chat.list.actions", { title: chat.title })}>
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              setTitle(chat.title);
              setOpen("rename");
            }}
          >
            <Pencil aria-hidden />
            {t("chat.list.rename")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setOpen("delete")}>
            <Trash2 aria-hidden />
            {t("chat.list.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open !== null} onOpenChange={close}>
        <DialogContent>
          {open === "rename" ? (
            <form onSubmit={submit} noValidate className="space-y-4">
              <DialogHeader>
                <DialogTitle>{t("chat.list.rename.title")}</DialogTitle>
              </DialogHeader>
              <Field id={`rename-${chat.id}`} label={t("chat.list.rename.label")}>
                <Input id={`rename-${chat.id}`} value={title} maxLength={TITLE_MAX} onChange={(event) => setTitle(event.target.value)} />
              </Field>
              {error != null && (
                <Alert variant="destructive">
                  <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
                </Alert>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={() => close(false)}>
                  {t("chat.cancel")}
                </Button>
                <Button type="submit" loading={chats.rename.isPending} disabled={!title.trim()}>
                  {t("chat.list.rename.save")}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{t("chat.list.delete.title")}</DialogTitle>
                <DialogDescription>{t("chat.list.delete.body", { title: chat.title })}</DialogDescription>
              </DialogHeader>
              {error != null && (
                <Alert variant="destructive">
                  <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
                </Alert>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={() => close(false)}>
                  {t("chat.cancel")}
                </Button>
                <Button variant="destructive" loading={chats.remove.isPending} onClick={() => chats.remove.mutate(chat.id, { onSuccess: () => { setOpen(null); onDeleted(); } })}>
                  {t("chat.list.delete")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
