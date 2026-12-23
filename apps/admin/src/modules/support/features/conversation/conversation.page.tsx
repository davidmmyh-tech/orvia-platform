import { ApiError } from "@orvistra/api-client";
import { ChatComposer } from "@orvistra/ui/app/chat-composer";
import { Loader } from "@orvistra/ui/app/loader";
import { useStickToBottom } from "@orvistra/ui/lib/use-stick-to-bottom";
import { cn } from "@orvistra/ui/lib/utils";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Switch } from "@orvistra/ui/ui/switch";
import type { ReactNode } from "react";
import { errorText } from "@/lib/error-text";
import { type SupportConversation, type SupportLine, supportPictureUrl } from "../../shared/support.service";
import { useConversation } from "./use-conversation";

type Props = {
  conversationId: string;
  staffId: string;
  /** Staff admins give a conversation to someone else. */
  canAssign: boolean;
  backLink: ReactNode;
  /** The way to an account in the admin, for staff who may open it; null otherwise. */
  accountLink: ((accountId: string, children: ReactNode) => ReactNode) | null;
};

/** A line's length. Mirrors the API's `SUPPORT_BOUNDS.line`. */
const LINE_MAX = 2000;
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const STATUS: Record<SupportConversation["status"], { label: string; tone: "warn" | "info" | "off" }> = {
  waiting_on_staff: { label: "Waiting on support", tone: "warn" },
  waiting_on_merchant: { label: "Waiting on the merchant", tone: "info" },
  closed: { label: "Closed", tone: "off" },
};

/**
 * One merchant's conversation with support (support-chat.md): the thread with staff's notes, who
 * has it, and the account beside it. Take it to answer; a note stays with staff. A merchant's
 * words are shown as written, Arabic too. UI only; see useConversation.
 */
export function ConversationPage({ conversationId, staffId, canAssign, backLink, accountLink }: Props) {
  const c = useConversation(conversationId, canAssign);
  const { conversation } = c;

  if (conversation.isPending)
    return (
      <div className="flex min-h-96 items-center justify-center">
        <Loader />
      </div>
    );
  if (conversation.isError) {
    const gone = conversation.error instanceof ApiError && conversation.error.status === 404;
    return (
      <Alert variant={gone ? "default" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>{gone ? "This conversation is gone: it was deleted 90 days after it closed, or with its user." : `The conversation could not be read. ${errorText(conversation.error)}`}</span>
          {gone ? backLink : <Button variant="outline" size="sm" onClick={() => void conversation.refetch()}>Try again</Button>}
        </AlertDescription>
      </Alert>
    );
  }

  const data = conversation.data;
  const closed = data.status === "closed";
  const mine = data.staff?.id === staffId;
  const takenByOther = data.staff !== null && !mine;
  const actionError = [c.take, c.assign, c.close].find((m) => m.isError)?.error;

  return (
    <section className="space-y-4">
      {backLink}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold">{data.context.userName}</h1>
        <Badge variant={STATUS[data.status].tone}>{STATUS[data.status].label}</Badge>
        <span className="text-sm text-muted-foreground">{data.staff ? `With ${mine ? "you" : data.staff.name}` : "Not taken"}</span>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {!closed && !data.staff && (
            <Button loading={c.take.isPending} onClick={() => c.take.mutate()}>
              Take it
            </Button>
          )}
          {!closed && canAssign && <AssignControl c={c} current={data.staff?.id ?? null} />}
          {!closed && (
            <Button variant="outline" loading={c.close.isPending} onClick={() => c.close.mutate()}>
              Close
            </Button>
          )}
        </div>
      </div>
      {/* Kept for an action's problem, so one appearing moves nothing. */}
      <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
        {actionError ? `That didn't work. ${errorText(actionError)}` : ""}
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <Thread lines={data.lines} closed={closed} takenByOther={takenByOther} c={c} />
        <Context data={data} accountLink={accountLink} />
      </div>
    </section>
  );
}

function AssignControl({ c, current }: { c: ReturnType<typeof useConversation>; current: string | null }) {
  const staff = c.answering.data ?? [];
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="support-assign" className="sr-only">
        Give to
      </Label>
      <Select value={current ?? ""} onValueChange={(value) => c.assign.mutate(value)} disabled={c.assign.isPending || !c.answering.isSuccess}>
        <SelectTrigger id="support-assign" className="w-48" aria-label="Give to">
          <SelectValue placeholder={c.answering.isError ? "Staff could not be read" : "Give to…"} />
        </SelectTrigger>
        <SelectContent>
          {staff.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Thread({ lines, closed, takenByOther, c }: { lines: SupportLine[]; closed: boolean; takenByOther: boolean; c: ReturnType<typeof useConversation> }) {
  const { scroller, content, follow } = useStickToBottom<HTMLDivElement, HTMLOListElement>();
  return (
    <div className="flex max-h-[calc(100dvh-16rem)] min-h-96 flex-col rounded-2xl border">
      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto p-4">
        <ol ref={content} className="space-y-3">
          {lines.map((line) => {
            const staffSide = line.author === "staff";
            return (
              <li key={line.id} className={cn("flex flex-col gap-1", staffSide ? "items-end" : "items-start")}>
                <span className="text-[13px] text-muted-foreground">
                  {line.internal ? `Note by ${line.staffName ?? "staff"}` : staffSide ? (line.staffName ?? "Support") : "Merchant"} · <span className="tabular-nums">{dateTimeFormat.format(new Date(line.createdAt))}</span>
                </span>
                <div className={cn("max-w-[85%] space-y-2 rounded-xl px-3 py-2", line.internal ? "border border-dashed bg-background" : staffSide ? "bg-primary text-primary-foreground" : "bg-subtle")}>
                  {line.pictureId && (
                    <a href={supportPictureUrl(line.pictureId, false)} target="_blank" rel="noopener noreferrer" aria-label="Open the picture" className="block">
                      <img src={supportPictureUrl(line.pictureId)} alt="A picture sent in the conversation" width={240} height={240} className="h-auto max-h-60 w-full rounded-lg object-cover" />
                    </a>
                  )}
                  {line.body && (
                    <p dir="auto" className="break-words whitespace-pre-wrap">
                      {line.body}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="border-t p-4">
        {closed ? (
          <p className="text-muted-foreground">This conversation is closed. The merchant's next message starts a new one.</p>
        ) : (
          <>
            {takenByOther && !c.note && <p className="mb-2 text-[13px] text-muted-foreground">Someone else has this conversation. You can add a note for staff.</p>}
            <ChatComposer
              id="support-reply"
              label={c.note ? "Write a note for staff" : "Answer the merchant"}
              sendLabel={c.note ? "Add note" : "Send"}
              maxLength={LINE_MAX}
              pending={c.write.isPending}
              error={c.write.isError ? `Not sent. ${errorText(c.write.error)}` : null}
              onSend={(line) => c.write.mutateAsync(line).then(follow)}
              extra={
                <div className="flex items-center gap-2">
                  <Switch id="support-note" checked={c.note} onCheckedChange={c.setNote} />
                  <Label htmlFor="support-note">Note for staff</Label>
                </div>
              }
            />
          </>
        )}
      </div>
    </div>
  );
}

/** Who wrote, and from where: the user, their account's plan and workspaces, the page. */
function Context({ data, accountLink }: { data: SupportConversation; accountLink: Props["accountLink"] }) {
  const ctx = data.context;
  const row = (label: string, value: ReactNode) => (
    <div className="space-y-0.5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  );
  return (
    <aside aria-label="Who wrote" className="space-y-3 rounded-2xl border p-4">
      <h2 className="font-semibold">Who wrote</h2>
      <dl className="space-y-3">
        {row("Email", <span dir="ltr">{ctx.userEmail}</span>)}
        {row("Language", ctx.userLocale === "ar" ? "Arabic" : "English")}
        {row("Account", accountLink ? accountLink(ctx.accountId, "Open the account") : <span className="text-muted-foreground">Seen by staff admins</span>)}
        {row("Plan", ctx.plan ?? "Free account")}
        {row("Wrote from", ctx.workspaceName ?? <span className="text-muted-foreground">A workspace since deleted</span>)}
        {ctx.page && row("Page", <code dir="ltr" className="text-[13px]">{ctx.page}</code>)}
        {row(
          "Workspaces",
          <ul className="list-inside list-disc">
            {ctx.workspaces.map((w) => (
              <li key={w.id}>{w.name}</li>
            ))}
          </ul>,
        )}
      </dl>
    </aside>
  );
}
