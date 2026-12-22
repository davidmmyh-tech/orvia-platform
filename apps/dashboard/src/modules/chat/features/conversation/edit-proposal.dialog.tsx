import { errorKeyOf } from "@orvistra/api-client/form";
import { Field } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useT } from "@/lib/i18n";
import type { ChatProposal } from "../../shared/chat.service";
import { useProposal } from "./use-proposal";

type Payload = Record<string, unknown>;
interface Task {
  role: string;
  what: string;
  waitsFor?: number | null;
}

/**
 * Changing a proposal before it is confirmed (ai-and-chat.md, Proposals): the words of each part
 * the Team lead wrote, one form. The API checks it by its kind, as the Team lead's own; what it
 * refuses shows here. A task can be removed; what waited for it then waits for nothing.
 */
export function EditProposalDialog({ workspaceId, conversationId, proposal, onClose }: { workspaceId: string; conversationId: string; proposal: ChatProposal; onClose: () => void }) {
  const { t } = useT();
  const act = useProposal(workspaceId, conversationId, proposal.id);
  const [draft, setDraft] = useState<Payload>(() => structuredClone(proposal.payload));
  const set = (key: string, value: unknown) => setDraft((old) => ({ ...old, [key]: value }));
  const text = (key: string) => (typeof draft[key] === "string" ? (draft[key] as string) : "");
  const tasks = (draft.tasks as Task[] | undefined) ?? [];
  const items = (draft.items as Array<{ words: string }> | undefined) ?? [];
  const removeTask = (at: number) =>
    set(
      "tasks",
      tasks.filter((_, index) => index !== at).map((task) => ({ ...task, waitsFor: task.waitsFor == null || task.waitsFor === at + 1 ? null : task.waitsFor > at + 1 ? task.waitsFor - 1 : task.waitsFor })),
    );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act.edit.mutate(draft, { onSuccess: onClose });
  };
  const field = (key: string, label: string, long = false) => (
    <Field id={`p-${proposal.id}-${key}`} label={label}>
      {long ? (
        <Textarea id={`p-${proposal.id}-${key}`} dir="auto" rows={3} value={text(key)} onChange={(event) => set(key, event.target.value)} />
      ) : (
        <Input id={`p-${proposal.id}-${key}`} dir="auto" value={text(key)} onChange={(event) => set(key, event.target.value)} />
      )}
    </Field>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !act.edit.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("chat.proposal.edit.title")}</DialogTitle>
          </DialogHeader>
          {proposal.kind === "campaign" && (
            <>
              {field("goal", t("chat.proposal.edit.goal"))}
              <ol className="space-y-3">
                {tasks.map((task, at) => (
                  <li key={at} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`p-${proposal.id}-task-${at}`} className="text-sm font-medium">
                        {at + 1}. {t(`roles.${task.role as "copywriter"}.name`)}
                      </label>
                      {tasks.length > 1 && (
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={t("chat.proposal.edit.remove", { n: String(at + 1) })} onClick={() => removeTask(at)}>
                          <Trash2 aria-hidden />
                        </Button>
                      )}
                    </div>
                    <Textarea id={`p-${proposal.id}-task-${at}`} dir="auto" rows={2} value={task.what} onChange={(event) => set("tasks", tasks.map((each, index) => (index === at ? { ...each, what: event.target.value } : each)))} />
                  </li>
                ))}
              </ol>
            </>
          )}
          {proposal.kind === "product_drafts" &&
            items.map((item, at) => (
              <Field key={at} id={`p-${proposal.id}-item-${at}`} label={t("chat.proposal.edit.product", { n: String(at + 1) })}>
                <Textarea id={`p-${proposal.id}-item-${at}`} dir="auto" rows={3} value={item.words} onChange={(event) => set("items", items.map((each, index) => (index === at ? { ...each, words: event.target.value } : each)))} />
              </Field>
            ))}
          {(proposal.kind === "product_work" || proposal.kind === "site_fill") && field("note", t("chat.proposal.edit.note"), true)}
          {proposal.kind === "page" && (
            <>
              {field("title", t("chat.proposal.edit.pageTitle"))}
              {field("note", t("chat.proposal.edit.note"), true)}
            </>
          )}
          {act.edit.error != null && (
            <Alert variant="destructive">
              <AlertDescription>{t(errorKeyOf(act.edit.error))}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={act.edit.isPending} onClick={onClose}>
              {t("chat.cancel")}
            </Button>
            <Button type="submit" loading={act.edit.isPending}>
              {t("chat.proposal.edit.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
