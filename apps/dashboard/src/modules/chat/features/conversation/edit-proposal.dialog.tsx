import { errorKeyOf } from "@orvistra/api-client/form";
import { Field } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import type { ChatProposalItem } from "../../shared/chat.service";
import { BriefEditor, briefOf, briefOrNone, briefPartOf, BriefView, campaignStyleOf, DIRECTION_MAX, PageKindSelect, pageKindOf, type Storyboard, StoryboardEditor, storyboardOf, storyboardProblem, StyleSelect, type TaskBrief, useVideoOptions } from "@/modules/team";
import { useProposal } from "./use-proposal";

/** The most pictures one product takes: the API's `MAX_PICTURES` (core/commerce, catalog-rules.ts), which checks it again. */
const PRODUCT_PICTURES_MAX = 12;

type Payload = Record<string, unknown>;
interface Product {
  words: string;
  fileIds?: string[];
}
interface Task {
  role: string;
  what: string;
  /** The task of the campaign it changes, once the campaign is approved. */
  changes?: string | null;
  waitsFor?: number | null;
  brief?: TaskBrief | null;
}

/**
 * Changing one item of a proposal before it starts (ai-and-chat.md, Proposals): the words the Team
 * chat wrote for that role, one form. The API checks it by its kind, as the Team chat's own; what
 * it refuses shows here. A campaign's task can be removed; what waited for it then waits for nothing.
 * A campaign's direction and what was decided for each task (its brief) are changed here too, one
 * task's brief open at a time. A video's storyboard is edited whole: its scenes moved, removed and
 * reworded, its shape, whether it loops and its sound (music, a voiceover); its pictures are the ones sent in the chat, so none is
 * added here. A product's pictures are the person's to choose: any is taken off, and others are added
 * from the workspace's files, the team's shots among them.
 */
export function EditProposalDialog({ workspaceId, conversationId, proposalId, index, item, leftBytes, onClose }: { workspaceId: string; conversationId: string; proposalId: string; index: number; item: ChatProposalItem; /** The storage left for pictures uploaded from the library; null for no limit. */ leftBytes: number | null; onClose: () => void }) {
  const { t } = useT();
  /** The task of a campaign whose brief is open for editing: one at a time. */
  const [briefOpen, setBriefOpen] = useState<number | null>(null);
  /** The product pictures are being added to, by its place. */
  const [picking, setPicking] = useState<number | null>(null);
  /** Why a storyboard cannot be saved as it is, once the person tried. */
  const [problem, setProblem] = useState<ReturnType<typeof storyboardProblem>>(null);
  const act = useProposal(workspaceId, conversationId, proposalId);
  /** What a video's sound can be asked with now: the voices, and how long a script may be. */
  const videoOptions = useVideoOptions(workspaceId);
  const edit = act.editItem;
  // Ids of the form's fields: one item of one proposal.
  const proposal = { id: `${proposalId}-${index}`, kind: item.kind };
  const [draft, setDraft] = useState<Payload>(() => structuredClone(item.payload));
  const set = (key: string, value: unknown) => setDraft((old) => ({ ...old, [key]: value }));
  const text = (key: string) => (typeof draft[key] === "string" ? (draft[key] as string) : "");
  const tasks = (draft.tasks as Task[] | undefined) ?? [];
  const items = (draft.items as Product[] | undefined) ?? [];
  const setProduct = (at: number, change: Partial<Product>) => set("items", items.map((each, index) => (index === at ? { ...each, ...change } : each)));
  const picked = picking === null ? [] : (items[picking]?.fileIds ?? []);
  const removeTask = (at: number) =>
    set(
      "tasks",
      tasks.filter((_, index) => index !== at).map((task) => ({ ...task, waitsFor: task.waitsFor == null || task.waitsFor === at + 1 ? null : task.waitsFor > at + 1 ? task.waitsFor - 1 : task.waitsFor })),
    );
  const board = storyboardOf(draft);
  const setBoard = (next: Storyboard) => {
    setProblem(null);
    setDraft((old) => ({ ...old, ...next }));
  };
  /** A campaign as it is sent: each task's brief with its empty lines left out, and none where nothing is decided. */
  const cleaned = (): Payload =>
    proposal.kind !== "campaign"
      ? draft
      : {
          ...draft,
          tasks: tasks.map(({ brief, ...task }) => {
            const kept = briefOrNone(briefOf(brief));
            return kept ? { ...task, brief: kept } : task;
          }),
        };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const found = proposal.kind === "video_work" ? storyboardProblem(board) : (tasks.map((task) => (task.brief?.video && task.brief.video.scenes.length > 0 ? storyboardProblem(task.brief.video, true) : null)).find(Boolean) ?? null);
    setProblem(found);
    if (!found) edit.mutate({ index, payload: cleaned() }, { onSuccess: onClose });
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
    <Dialog open onOpenChange={(open) => !open && !edit.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("chat.proposal.edit.title")}</DialogTitle>
          </DialogHeader>
          {proposal.kind === "campaign" && (
            <>
              {field("goal", t("chat.proposal.edit.goal"))}
              <Field id={`p-${proposal.id}-direction`} label={t("chat.proposal.edit.direction")} hint={t("chat.proposal.edit.direction.hint", { max: String(DIRECTION_MAX) })}>
                <Textarea id={`p-${proposal.id}-direction`} dir="auto" rows={3} maxLength={DIRECTION_MAX} value={text("direction")} onChange={(event) => set("direction", event.target.value)} />
              </Field>
              <StyleSelect id={`p-${proposal.id}-style`} value={campaignStyleOf(draft.style)} onChange={(style) => set("style", style)} />
              <ol className="space-y-3">
                {tasks.map((task, at) => (
                  <li key={at} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`p-${proposal.id}-task-${at}`} className="text-sm font-medium">
                        {at + 1}. {t(`roles.${task.role as "social"}.name`)}
                      </label>
                      {tasks.length > 1 && (
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={t("chat.proposal.edit.remove", { n: String(at + 1) })} onClick={() => removeTask(at)}>
                          <Trash2 aria-hidden />
                        </Button>
                      )}
                    </div>
                    <Textarea id={`p-${proposal.id}-task-${at}`} dir="auto" rows={2} value={task.what} onChange={(event) => set("tasks", tasks.map((each, index) => (index === at ? { ...each, what: event.target.value } : each)))} />
                    {/* What was decided for the task: a locked summary, opened one task at a time. */}
                    {briefPartOf(task.role) && (
                      <div className="space-y-2 rounded-lg bg-subtle px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-semibold">{t("team.brief.title")}</p>
                          <Button type="button" variant="ghost" size="sm" aria-expanded={briefOpen === at} aria-label={t("chat.proposal.edit.brief", { n: String(at + 1) })} onClick={() => setBriefOpen(briefOpen === at ? null : at)}>
                            <Pencil aria-hidden />
                            {t(briefOpen === at ? "team.plan.task.done" : "team.plan.task.edit")}
                          </Button>
                        </div>
                        {briefOpen === at ? (
                          <BriefEditor
                            workspaceId={workspaceId}
                            role={task.role}
                            // A product's photo can be added here. A video's pictures are the ones sent in the chat.
                            library={task.role === "designer" ? { leftBytes } : undefined}
                            // As it is being written: an empty line just added stays until it is sent (`cleaned`).
                            value={task.brief ?? null}
                            designer={tasks.some((each) => each.role === "designer")}
                            onChange={(brief) => {
                              setProblem(null);
                              set("tasks", tasks.map((each, index) => (index === at ? { ...each, brief } : each)));
                            }}
                          />
                        ) : briefOrNone(briefOf(task.brief)) ? (
                          <BriefView workspaceId={workspaceId} brief={briefOrNone(briefOf(task.brief))!} />
                        ) : (
                          <p className="text-[13px] text-muted-foreground">{t("team.brief.none")}</p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
          {proposal.kind === "product_drafts" &&
            items.map((item, at) => (
              <div key={at} className="space-y-3">
                <Field id={`p-${proposal.id}-item-${at}`} label={t("chat.proposal.edit.product", { n: String(at + 1) })}>
                  <Textarea id={`p-${proposal.id}-item-${at}`} dir="auto" rows={3} value={item.words} onChange={(event) => setProduct(at, { words: event.target.value })} />
                </Field>
                <div role="group" aria-labelledby={`p-${proposal.id}-pictures-${at}`} className="space-y-2">
                  <p id={`p-${proposal.id}-pictures-${at}`} className="text-sm font-medium">
                    {t("chat.proposal.pictures")}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {(item.fileIds ?? []).map((fileId, place) => (
                      <PictureTile key={fileId} workspaceId={workspaceId} fileId={fileId} name={t("chat.proposal.picture", { n: String(place + 1) })} className="size-20" onRemove={() => setProduct(at, { fileIds: (item.fileIds ?? []).filter((id) => id !== fileId) })} />
                    ))}
                    <Button type="button" variant="outline" size="sm" disabled={(item.fileIds ?? []).length >= PRODUCT_PICTURES_MAX} onClick={() => setPicking(at)}>
                      {t("chat.proposal.edit.pictures.add")}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          {(proposal.kind === "product_work" || proposal.kind === "site_fill") && field("note", t("chat.proposal.edit.note"), true)}
          {proposal.kind === "video_work" && <StoryboardEditor workspaceId={workspaceId} value={board} onChange={setBoard} options={videoOptions} />}
          {proposal.kind === "page" && (
            <>
              {field("title", t("chat.proposal.edit.pageTitle"))}
              <PageKindSelect id={`p-${proposal.id}-kind`} value={pageKindOf(draft.pageKind)} onChange={(kind) => set("pageKind", kind)} again={Boolean(draft.changes)} />
              {field("note", t("chat.proposal.edit.note"), true)}
            </>
          )}
          {/* Always there, so saying why it cannot be saved moves nothing. */}
          <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
            {problem ? t(`team.brief.problem.${problem}`) : ""}
          </p>
          {edit.error != null && (
            <Alert variant="destructive">
              <AlertDescription>{t(errorKeyOf(edit.error))}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={edit.isPending} onClick={onClose}>
              {t("chat.cancel")}
            </Button>
            <Button type="submit" loading={edit.isPending}>
              {t("chat.proposal.edit.save")}
            </Button>
          </DialogFooter>
        </form>
        {/* Outside the form: what is submitted in the picker is not this item. */}
        <FileLibraryDialog open={picking !== null} onOpenChange={(open) => !open && setPicking(null)} workspaceId={workspaceId} max={PRODUCT_PICTURES_MAX - picked.length} alreadyAdded={picked} leftBytes={leftBytes} onAdd={(files) => picking !== null && setProduct(picking, { fileIds: [...picked, ...files.map((file) => file.id)] })} />
      </DialogContent>
    </Dialog>
  );
}
