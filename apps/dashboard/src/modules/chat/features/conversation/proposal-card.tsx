import { errorKeyOf } from "@orvistra/api-client/form";
import { LogoTile } from "@orvistra/brand";
import { dirFor } from "@orvistra/i18n";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, Pencil } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ApiError } from "@/lib/api";
import { CreditsWays } from "@/lib/credits-help";
import { CostNote } from "@/lib/flow/cost-note";
import { DroppedNote } from "@/lib/flow/dropped-note";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { storageUse } from "@/lib/limits";
import { ShowNewer } from "@/lib/review/review-card";
import type { Me } from "@/lib/session";
import { ROLE_IDS } from "@/lib/roles/role-ids";
import type { ChatProposal, ChatProposalItem } from "../../shared/chat.service";
import { EditProposalDialog } from "./edit-proposal.dialog";
import { hasCards, StartedWork } from "./started-work";
import { isUndecided } from "./thread-rules";
import { useProposal } from "./use-proposal";
import { BriefView, briefOf, campaignStyleOf, pageKindOf, storyboardOf, StoryboardView } from "@/modules/team";

/** The kinds this page draws and edits; another one shows as other work, and is still confirmed with the rest. */
const KINDS = ["campaign", "product_drafts", "product_work", "video_work", "site_fill", "page"] as const;
type Kind = (typeof KINDS)[number];
const kindOf = (kind: string): Kind | null => ((KINDS as readonly string[]).includes(kind) ? (kind as Kind) : null);
type RoleId = (typeof ROLE_IDS)[number];
/** The refusals the card says itself once the chat is read again: it was decided, it is outdated, or it waits for a reply. */
const TOLD_BY_CARD = ["proposal_decided", "proposal_outdated", "proposal_held"];
const roleOf = (role: string | null): RoleId | null => ((ROLE_IDS as readonly string[]).includes(role ?? "") ? (role as RoleId) : null);

interface Task {
  role: string;
  what: string;
  /** The task of the campaign it changes, once the campaign is approved. */
  changes?: string | null;
  waitsFor?: number | null;
  brief?: unknown;
}

/**
 * The work the Team chat proposed (ai-and-chat.md, Proposals): one card, an item for each role
 * that has something to do, then one Confirm and Not now. A campaign says its direction and, under
 * each task, what was decided for it (its pictures, its storyboard, its page's sections); a video
 * its storyboard, scene by scene; a product the very pictures it gets. Once confirmed, an item
 * that started becomes its work's own card, what was asked for folded above it (StartedWork); one that was refused says why. Beside Confirm, one fixed
 * line says what confirming does and costs, with the credits left. What the API still notes about
 * the work stays on the card after confirming (its posts have no channel to go out on), with the
 * way to settle it. What of the work could not be prepared is said on the card, and a work of
 * which nothing could be is that notice alone, with nothing to confirm. It never offers what no longer
 * stands (When a card is outdated): while something said after it is answered (`held`) it keeps its
 * buttons, but Confirm and changing wait; when a newer card took its place it says so, folds and has none,
 * except for what of it already started. It sits inside a reply, which reads in its own direction: the card is laid out
 * in the dashboard's, and only the text the team wrote follows its own. UI only; see useProposal.
 */
export function ProposalCard({
  workspaceId,
  conversationId,
  proposal,
  account,
  held = false,
  newest,
}: {
  workspaceId: string;
  conversationId: string;
  proposal: ChatProposal;
  /** The workspace's account, for the credits left beside Confirm. */
  account?: Me["accounts"][number];
  /** This page is answering something said after the card. The API's own answer (`standing`) says the same for everyone else. */
  held?: boolean;
  /** The card each piece of work is in now, by the work's id: work another card changed since is shown there. */
  newest?: ReadonlyMap<string, string>;
}) {
  const { t, locale } = useT();
  const act = useProposal(workspaceId, conversationId, proposal.id);
  const [editing, setEditing] = useState<number | null>(null);
  const undecided = isUndecided(proposal);
  const outdated = proposal.standing === "replaced";
  const waits = undecided && (held || proposal.standing === "held");
  const busy = act.confirm.isPending || act.dismiss.isPending;
  const failed = act.confirm.error ?? act.dismiss.error;
  const error = failed instanceof ApiError && TOLD_BY_CARD.includes(failed.errorCode) ? null : failed;
  const title = t("chat.proposal.title");
  const anyStarted = proposal.items.some((item) => item.state === "started");

  if (proposal.items.length === 0)
    return (
      <div dir={dirFor(locale)}>
        <DroppedNote alone dropped={proposal.dropped} />
      </div>
    );

  const items = (
    <ol aria-label={t("chat.proposal.items")} className="divide-y divide-border">
      {proposal.items.map((item, index) => (
        <ProposalItem
          key={index}
          workspaceId={workspaceId}
          conversationId={conversationId}
          proposalId={proposal.id}
          item={item}
          account={account}
          outdated={outdated && item.state !== "started"}
          newest={newest}
          // An item is changed while the work is still to decide, it has not started, and the caller may confirm it.
          onEdit={undecided && proposal.canConfirm && item.state !== "started" && kindOf(item.kind) ? () => setEditing(index) : null}
          editWaits={busy || waits}
        />
      ))}
    </ol>
  );

  return (
    // Marked as a review card is, so the card it replaced can lead here.
    <section dir={dirFor(locale)} aria-label={title} aria-busy={act.confirm.isPending} data-review={proposal.id} tabIndex={-1} className="space-y-3 rounded-2xl border border-border bg-card p-4 outline-none focus-visible:ring-4 focus-visible:ring-focus">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-muted-foreground">{title}</p>
        {proposal.status === "confirmed" && <Badge variant="ok">{t("chat.proposal.confirmed")}</Badge>}
        {proposal.status === "partial" && <Badge variant="warn">{t("chat.proposal.partial")}</Badge>}
        {proposal.status === "dismissed" && <Badge variant="off">{t(outdated ? "chat.proposal.outdated" : "chat.proposal.dismissed")}</Badge>}
      </div>

      {/* Nothing of it started: what it was stays one click away, and the way on is the newer card. */}
      {outdated && !anyStarted ? <Asked folded>{items}</Asked> : items}
      {outdated && proposal.replacedById && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <p className="min-w-0 flex-1 basis-60 text-muted-foreground">{t(anyStarted ? "chat.proposal.outdated.rest" : "chat.proposal.outdated.detail")}</p>
          <ShowNewer cardId={proposal.replacedById} />
        </div>
      )}

      {proposal.status !== "dismissed" && <DroppedNote dropped={proposal.dropped} />}
      {/* What the API notes about the work, each time the card is read: before confirming, and after it for what still holds. */}
      {proposal.status !== "dismissed" && proposal.notes.length > 0 && (
        <ul className="space-y-2 rounded-xl bg-tone-warn px-3 py-2 text-[13px] text-tone-warn-foreground">
          {proposal.notes.map((note) => (
            <li key={note} className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1">{t(`chat.proposal.note.${note}`)}</span>
              {note === "no_social_account" && (
                <Button asChild size="sm" variant="outline">
                  <Link to="/w/$workspaceId/channels" params={{ workspaceId }}>
                    {t("chat.proposal.note.channels")}
                  </Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {act.confirm.isPending && (
        <p role="status" className="text-[13px] text-muted-foreground">
          {t("chat.proposal.confirming")}
        </p>
      )}
      {proposal.status === "partial" && !act.confirm.isPending && <p className="text-[13px] text-muted-foreground">{t("chat.proposal.partial.detail")}</p>}
      {/* The request itself failed (no connection, no access): nothing is known to have started. */}
      {error != null && (
        <p role="alert" className="text-[13px] text-error">
          {t(errorKeyOf(error))}
        </p>
      )}

      {/* Always beside Confirm: what it does and costs. */}
      {undecided && proposal.canConfirm && <CostNote kind="confirm" account={account} />}
      {undecided && (
        <div className="flex flex-wrap items-center gap-2">
          {proposal.canConfirm ? (
            <Button size="sm" loading={act.confirm.isPending} disabled={act.dismiss.isPending || waits} onClick={() => act.confirm.mutate()}>
              <Check aria-hidden />
              {t(proposal.status === "partial" ? "chat.proposal.rest" : proposal.status === "failed" || act.confirm.error != null ? "chat.proposal.again" : "chat.proposal.confirm")}
            </Button>
          ) : (
            <p className="text-[13px] text-muted-foreground">{t("chat.proposal.managers")}</p>
          )}
          <Button size="sm" variant="ghost" loading={act.dismiss.isPending} disabled={busy && !act.dismiss.isPending} onClick={() => act.dismiss.mutate()}>
            {t(proposal.status === "partial" ? "chat.proposal.leave" : "chat.proposal.dismiss")}
          </Button>
          {/* What was said after the card, last and on its own line: no button moves as it comes and goes. */}
          {proposal.canConfirm && (waits || proposal.standing === "earlier") && <p className="basis-full text-[13px] text-muted-foreground">{t(waits ? "chat.proposal.held" : "chat.proposal.earlier")}</p>}
        </div>
      )}
      {editing !== null && proposal.items[editing] && <EditProposalDialog workspaceId={workspaceId} conversationId={conversationId} proposalId={proposal.id} index={editing} item={proposal.items[editing]} leftBytes={account ? storageUse(account).leftBytes : null} onClose={() => setEditing(null)} />}
    </section>
  );
}

/** One item of the work: who does it, what it will do, and where it stands. `outdated`: it never started, and a newer card took its place. */
function ProposalItem({
  workspaceId,
  conversationId,
  proposalId,
  item,
  account,
  outdated,
  newest,
  onEdit,
  editWaits,
}: {
  workspaceId: string;
  conversationId: string;
  proposalId: string;
  item: ChatProposalItem;
  account: Me["accounts"][number] | undefined;
  outdated: boolean;
  newest: ReadonlyMap<string, string> | undefined;
  onEdit: (() => void) | null;
  /** It can be changed, but not now: its button keeps its place. */
  editWaits: boolean;
}) {
  const { t } = useT();
  const kind = kindOf(item.kind);
  const role = roleOf(item.role);
  const p = item.payload;
  const text = (key: string) => (typeof p[key] === "string" ? (p[key] as string) : "");
  // What it will do, in a line: every picture is the Designer's, product shots included; a 3D model is the Product designer's.
  const what = !kind
    ? t("chat.proposal.kind.other")
    : kind === "product_work"
      ? t(p.make === "model3d" ? "chat.proposal.kind.model3d" : "chat.proposal.kind.product_shots")
      : kind === "video_work"
        ? t("chat.proposal.kind.video_work")
        : t(`chat.proposal.kind.${kind}`);
  const who = role ? t(`roles.${role}.name`) : t("chat.team");
  const products = (p.items as Array<{ words: string; fileIds?: string[] }> | undefined) ?? [];

  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start gap-2">
        {role ? <AgentAvatar id={role} size={24} /> : <LogoTile size={24} decorative />}
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">{who}</span>
          <span className="text-muted-foreground">{" · "}</span>
          <span>{what}</span>
        </p>
        {onEdit && (
          <Button size="icon-sm" variant="ghost" disabled={editWaits} aria-label={t("chat.proposal.change.item", { who, what })} onClick={onEdit}>
            <Pencil aria-hidden />
          </Button>
        )}
        {outdated && <Badge variant="off">{t("chat.proposal.outdated")}</Badge>}
      </div>

      <div className="space-y-2 ps-8">
        <Asked folded={hasCards(item)}>
        {kind === "campaign" && (
          <>
            <p className="text-sm font-medium" dir="auto">
              {text("goal")}
            </p>
            {text("direction") && (
              <p className="text-sm">
                <span className="text-muted-foreground">{t("chat.proposal.direction")}</span> <span dir="auto" className="whitespace-pre-line">{text("direction")}</span>
              </p>
            )}
            {campaignStyleOf(p.style) && (
              <p className="text-sm">
                <span className="text-muted-foreground">{t("team.style.label")}:</span> <span className="font-medium">{t(`team.style.${campaignStyleOf(p.style)!}`)}</span>
              </p>
            )}
            <ol className="space-y-1.5 text-sm">
              {((p.tasks as Task[] | undefined) ?? []).map((task, index) => {
                const brief = briefOf(task.brief);
                return (
                  <li key={index} className="flex gap-2">
                    <span className="text-muted-foreground tabular-nums">{index + 1}.</span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p>
                        <span className="font-medium">{t(`roles.${task.role as "social"}.name`)}</span>
                        {": "}
                        <span dir="auto">{saidDates(task.what)}</span>
                        {task.waitsFor ? <span className="text-muted-foreground"> {t("chat.proposal.after", { n: String(task.waitsFor) })}</span> : null}
                        {task.changes ? <span className="text-muted-foreground"> {t("chat.proposal.changes")}</span> : null}
                      </p>
                      {/* What was decided for the task: what the person confirms, not its text alone. */}
                      {brief && (
                        <div className="rounded-lg bg-subtle px-3 py-2">
                          <BriefView workspaceId={workspaceId} brief={brief} />
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
        {kind === "product_drafts" && (
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {products.map((product, index) => (
              <li key={index} dir="auto">
                {product.words}
                {/* Which pictures, not how many: the person chooses between their own and the team's, so they see them before confirming. */}
                {product.fileIds && product.fileIds.length > 0 && (
                  <div role="group" aria-label={t("chat.proposal.pictures")} className="mt-1.5 flex flex-wrap gap-2">
                    {product.fileIds.map((fileId, at) => (
                      <PictureTile key={fileId} workspaceId={workspaceId} fileId={fileId} name={t("chat.proposal.picture", { n: String(at + 1) })} className="size-14" />
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {/* A video shows every choice made for it, not its note alone. */}
        {kind === "video_work" && <StoryboardView workspaceId={workspaceId} board={storyboardOf(p)} />}
        {(kind === "product_work" || kind === "site_fill") && text("note") && (
          <p className="text-sm text-muted-foreground" dir="auto">
            {text("note")}
          </p>
        )}
        {kind === "page" && (
          <div className="space-y-1 text-sm">
            <p className="font-medium" dir="auto">
              {text("title")}
            </p>
            {pageKindOf(p.pageKind) && <p className="text-muted-foreground">{t("team.pageKind.is", { kind: t(`team.pageKind.${pageKindOf(p.pageKind)!}`) })}</p>}
            <p className="text-muted-foreground" dir="auto">
              {text("note")}
            </p>
          </div>
        )}

        </Asked>
        {item.state === "started" && !hasCards(item) && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="ok">{t("chat.proposal.started")}</Badge>
            {item.target && <ResultLink workspaceId={workspaceId} target={item.target} id={item.targetId} />}
          </div>
        )}
        {item.state === "refused" && !outdated && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <p className="min-w-0 flex-1 basis-60 text-error">
              {t("chat.proposal.refused")} {t(`error.${item.errorCode ?? "internal_error"}` as never)}
            </p>
            {item.errorCode === "credits_exhausted" && account && <CreditsWays account={account} />}
          </div>
        )}
      </div>
      {hasCards(item) && <StartedWork workspaceId={workspaceId} conversationId={conversationId} proposalId={proposalId} item={item} newest={newest} names={kind === "product_drafts" ? products.map((product) => product.words) : []} />}
    </li>
  );
}

/** What was asked for: open while it is decided, folded once its work's own card is under it. */
function Asked({ folded, children }: { folded: boolean; children: ReactNode }) {
  const { t } = useT();
  if (!folded) return <>{children}</>;
  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer rounded text-[13px] text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary">{t("chat.proposal.asked")}</summary>
      <div className="mt-2 space-y-2">{children}</div>
    </details>
  );
}

/** Where an item's work is, once it started: for one that does not say what it started. */
function ResultLink({ workspaceId, target, id }: { workspaceId: string; target: NonNullable<ChatProposalItem["target"]>; id: string | null }) {
  const { t } = useT();
  const label = (
    <>
      {t(`chat.proposal.open.${target}`)}
      <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
    </>
  );
  const link = { variant: "outline" as const, size: "sm" as const, asChild: true };
  if (target === "campaign" && id)
    return (
      <Button {...link}>
        <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId: id }}>
          {label}
        </Link>
      </Button>
    );
  if (target === "page" && id)
    return (
      <Button {...link}>
        <Link to="/w/$workspaceId/website/pages/$pageId" params={{ workspaceId, pageId: id }}>
          {label}
        </Link>
      </Button>
    );
  const to = ({ campaign: "/w/$workspaceId/team/tasks", page: "/w/$workspaceId/website/editor", product_work: "/w/$workspaceId/team/tasks", video_work: "/w/$workspaceId/team/video", product_drafts: "/w/$workspaceId/products", site_fill: "/w/$workspaceId/website/editor" } as const)[target];
  return (
    <Button {...link}>
      <Link to={to} params={{ workspaceId }}>
        {label}
      </Link>
    </Button>
  );
}
