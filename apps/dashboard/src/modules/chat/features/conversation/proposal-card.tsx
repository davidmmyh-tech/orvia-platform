import { errorKeyOf } from "@orvistra/api-client/form";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, Pencil } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { ChatProposal } from "../../shared/chat.service";
import { EditProposalDialog } from "./edit-proposal.dialog";
import { useProposal } from "./use-proposal";

/** The kinds this page draws; another one shows its kind's name only, and still confirms. */
const KINDS = ["campaign", "product_drafts", "product_work", "site_fill", "page"] as const;
type Kind = (typeof KINDS)[number];
const isKind = (kind: string): kind is Kind => (KINDS as readonly string[]).includes(kind);

interface Task {
  role: string;
  what: string;
  waitsFor?: number | null;
}

/**
 * Work the Team lead proposed (ai-and-chat.md, Proposals): what it is and who makes it, then
 * Confirm and Not now. Once confirmed, the way to where the work is. UI only; see useProposal.
 */
export function ProposalCard({ workspaceId, conversationId, proposal }: { workspaceId: string; conversationId: string; proposal: ChatProposal }) {
  const { t } = useT();
  const act = useProposal(workspaceId, conversationId, proposal.id);
  const [editing, setEditing] = useState(false);
  const kind = isKind(proposal.kind) ? proposal.kind : null;
  const p = proposal.payload as Record<string, unknown>;
  const text = (key: string) => (typeof p[key] === "string" ? (p[key] as string) : "");
  const open = proposal.status === "open" || proposal.status === "failed";
  // Whose work it is: every picture is the Designer's, product shots included; a 3D model is the Product designer's.
  const title = t(!kind ? "chat.proposal.kind.other" : kind === "product_work" && p.make !== "model3d" ? "chat.proposal.kind.product_shots" : `chat.proposal.kind.${kind}`);
  const busy = act.confirm.isPending || act.dismiss.isPending;
  const error = act.confirm.error ?? act.dismiss.error;

  return (
    <section aria-label={title} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-muted-foreground">{title}</p>
        {proposal.status === "confirmed" && <Badge variant="ok">{t("chat.proposal.confirmed")}</Badge>}
        {proposal.status === "dismissed" && <Badge variant="off">{t("chat.proposal.dismissed")}</Badge>}
      </div>

      {kind === "campaign" && (
        <div className="space-y-2">
          <p className="font-medium" dir="auto">
            {text("goal")}
          </p>
          <ol className="space-y-1.5 text-sm">
            {((p.tasks as Task[] | undefined) ?? []).map((task, index) => (
              <li key={index} className="flex gap-2">
                <span className="text-muted-foreground tabular-nums">{index + 1}.</span>
                <span>
                  <span className="font-medium">{t(`roles.${task.role as "social"}.name`)}</span>
                  {": "}
                  <span dir="auto">{task.what}</span>
                  {task.waitsFor ? <span className="text-muted-foreground"> {t("chat.proposal.after", { n: String(task.waitsFor) })}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {kind === "product_drafts" && (
        <ul className="list-disc space-y-1 ps-5 text-sm">
          {((p.items as Array<{ words: string; fileIds?: string[] }> | undefined) ?? []).map((item, index) => (
            <li key={index} dir="auto">
              {item.words}
              {item.fileIds && item.fileIds.length > 0 ? <span className="text-muted-foreground"> {t("chat.proposal.pictures", { n: String(item.fileIds.length) })}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {kind === "product_work" && (
        <p className="text-sm" dir="auto">
          <span className="font-medium">{t(p.make === "model3d" ? "chat.proposal.model3d" : "chat.proposal.shots")}</span>
          {text("note") ? `: ${text("note")}` : ""}
        </p>
      )}
      {kind === "site_fill" && text("note") && (
        <p className="text-sm" dir="auto">
          {text("note")}
        </p>
      )}
      {kind === "page" && (
        <div className="space-y-1 text-sm">
          <p className="font-medium" dir="auto">
            {text("title")}
          </p>
          <p className="text-muted-foreground" dir="auto">
            {text("note")}
          </p>
        </div>
      )}

      {open && proposal.notes.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-muted px-3 py-2 text-[13px] text-muted-foreground">
          {proposal.notes.map((note) => (
            <li key={note}>{t(`chat.proposal.note.${note}`)}</li>
          ))}
        </ul>
      )}

      {proposal.status === "failed" && proposal.errorCode && !error && (
        <p role="alert" className="text-[13px] text-error">
          {t(`error.${proposal.errorCode}` as never)}
        </p>
      )}
      {error != null && (
        <p role="alert" className="text-[13px] text-error">
          {t(errorKeyOf(error))}
        </p>
      )}

      {open && (
        <div className="flex flex-wrap items-center gap-2">
          {proposal.canConfirm ? (
            <Button size="sm" loading={act.confirm.isPending} disabled={act.dismiss.isPending} onClick={() => act.confirm.mutate()}>
              <Check aria-hidden />
              {t(proposal.status === "failed" ? "chat.proposal.again" : "chat.proposal.confirm")}
            </Button>
          ) : (
            <p className="text-[13px] text-muted-foreground">{t("chat.proposal.managers")}</p>
          )}
          {proposal.canConfirm && kind && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              {t("chat.proposal.change")}
            </Button>
          )}
          <Button size="sm" variant="ghost" loading={act.dismiss.isPending} disabled={busy && !act.dismiss.isPending} onClick={() => act.dismiss.mutate()}>
            {t("chat.proposal.dismiss")}
          </Button>
        </div>
      )}
      {proposal.status === "confirmed" && proposal.result && <ResultLink workspaceId={workspaceId} result={proposal.result} />}
      {editing && <EditProposalDialog workspaceId={workspaceId} conversationId={conversationId} proposal={proposal} onClose={() => setEditing(false)} />}
    </section>
  );
}

/** Where the work is, once it was handed over. */
function ResultLink({ workspaceId, result }: { workspaceId: string; result: NonNullable<ChatProposal["result"]> }) {
  const { t } = useT();
  const label = (
    <>
      {t(`chat.proposal.open.${result.target}`)}
      <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
    </>
  );
  const link = { variant: "outline" as const, size: "sm" as const, asChild: true };
  if (result.target === "campaign" && result.id)
    return (
      <Button {...link}>
        <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId: result.id }}>
          {label}
        </Link>
      </Button>
    );
  if (result.target === "page" && result.id)
    return (
      <Button {...link}>
        <Link to="/w/$workspaceId/website/pages/$pageId" params={{ workspaceId, pageId: result.id }}>
          {label}
        </Link>
      </Button>
    );
  if (result.target === "product_work")
    return (
      <Button {...link}>
        <Link to="/w/$workspaceId/team/tasks" params={{ workspaceId }}>
          {label}
        </Link>
      </Button>
    );
  const to = result.target === "product_drafts" ? "/w/$workspaceId/products" : "/w/$workspaceId/website/editor";
  return (
    <Button {...link}>
      <Link to={to} params={{ workspaceId }}>
        {label}
      </Link>
    </Button>
  );
}
