import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Link } from "@tanstack/react-router";
import { MessagesSquare, SendHorizontal } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { useT } from "@/lib/i18n";
import { RICH_TEXT_CLASS, RichText } from "@/lib/rich-text";
import { RateOutput } from "@/lib/feedback/rate-output";
import { ReplyChoices } from "@/lib/reply-choices";
import { useStickToBottom } from "@/lib/use-stick-to-bottom";
import type { RoleId } from "../../shared/team.service";
import { useRoleTalk } from "./use-role-talk";

/** Mirrors the API's limit on a message (TALK_MESSAGE_MAX); the API still checks. */
const MESSAGE_MAX = 2000;
const GENERAL = "general";

/**
 * Talking to one role (team-roles.md, Talking to a role): choose what it is about (a campaign, or
 * nothing in particular), read the conversation and ask. The role that leads the campaign chats
 * (`leadsChat`, from the API's abilities) has its conversation about a campaign in that campaign:
 * choosing one shows the way there instead. UI only; see useRoleTalk.
 */
export function RoleTalkDialog({ workspaceId, roleId, leadsChat, onClose }: { workspaceId: string; roleId: RoleId; leadsChat: boolean; onClose: () => void }) {
  const { t } = useT();
  const { campaigns, campaignId, inCampaignChat, about, chat, ask, asking, writing, error } = useRoleTalk(workspaceId, roleId, leadsChat);
  const [text, setText] = useState("");
  const role = t(`roles.${roleId}.name`);
  const count = chat.data?.messages.length ?? 0;
  // The newest writing stays in view as it grows, unless the person scrolled up to read.
  const { scroller, content: log, follow } = useStickToBottom();

  const content = text.trim();
  const send = () => {
    if (!content || asking !== null) return;
    follow();
    ask(content, () => setText(""));
  };
  /** The role's last answer ended by asking for a choice: its options, until the next question is asked. */
  const last = chat.data?.messages.at(-1);
  const choices = asking === null && last?.role === "assistant" ? last.choices : [];
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[min(44rem,calc(100dvh-2rem))] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <AgentAvatar id={roleId} size={44} />
            <div className="min-w-0 space-y-0.5 text-start">
              <DialogTitle>{t("team.talk.title", { role })}</DialogTitle>
              <DialogDescription>{t(`roles.${roleId}.summary`)}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <span id="talk-about" className="text-sm font-medium">
            {t("team.talk.about")}
          </span>
          <Select value={campaignId ?? GENERAL} onValueChange={(value) => about(value === GENERAL ? null : value)} disabled={asking !== null}>
            <SelectTrigger aria-labelledby="talk-about" size="sm" className="max-w-full min-w-48 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={GENERAL}>{t("team.talk.general")}</SelectItem>
              {campaigns.map((campaign) => (
                <SelectItem key={campaign.id} value={campaign.id}>
                  {campaign.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div ref={scroller} role="log" aria-label={t("team.talk.log")} className="relative min-h-0 flex-1 overflow-y-auto rounded-xl border bg-background p-3">
          <div ref={log} className="flex min-h-full flex-col gap-3">
          {inCampaignChat && campaignId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
              <p className="max-w-md text-muted-foreground">{t("team.talk.inCampaign", { role })}</p>
              <Button asChild>
                <Link to="/w/$workspaceId/campaigns/$campaignId" params={{ workspaceId, campaignId }}>
                  <MessagesSquare aria-hidden />
                  {t("team.talk.openCampaign")}
                </Link>
              </Button>
            </div>
          ) : chat.isPending ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader label={t("team.talk.loading")} />
            </div>
          ) : chat.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                {t("team.talk.loadFailed")}
                <Button variant="outline" size="sm" onClick={() => void chat.refetch()}>
                  {t("team.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : count === 0 && asking === null ? (
            <p className="flex flex-1 items-center justify-center px-6 text-center text-muted-foreground">{t(`team.talk.empty.${roleId}`)}</p>
          ) : (
            chat.data.messages.map((message) =>
              message.role === "user" ? (
                <Said key={message.id} text={message.content} />
              ) : (
                <div key={message.id} className="flex items-start gap-2.5">
                  <AgentAvatar id={roleId} size={28} />
                  <div className="min-w-0 flex-1">
                    <div dir="auto" className={RICH_TEXT_CLASS}>
                      <RichText>{message.content}</RichText>
                    </div>
                    <RateOutput workspaceId={workspaceId} kind="role_reply" outputId={message.id} className="mt-1" />
                  </div>
                </div>
              ),
            )
          )}
          {asking !== null && (
            <>
              <Said text={asking} />
              <div className="flex items-start gap-2.5">
                <AgentAvatar id={roleId} size={28} />
                {writing ? (
                  <div dir="auto" className={`min-w-0 flex-1 ${RICH_TEXT_CLASS}`}>
                    <RichText>{writing}</RichText>
                  </div>
                ) : (
                  <Loader inline label={t("team.talk.thinking")} className="min-h-7" />
                )}
              </div>
            </>
          )}
          <ReplyChoices
            choices={choices}
            label={t("team.talk.choices")}
            onPick={(choice) => {
              follow();
              ask(choice, () => undefined);
            }}
          />
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{t(`error.${error}` as never)}</AlertDescription>
          </Alert>
        )}

        <form
          className="flex items-end gap-2 rounded-2xl border border-input bg-card p-2"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <Textarea
            dir="auto"
            aria-label={t("team.talk.message")}
            placeholder={t("team.talk.placeholder", { role })}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            disabled={inCampaignChat}
            maxLength={MESSAGE_MAX}
            className="max-h-40 min-h-11 resize-none border-0 bg-transparent py-2.5 shadow-none focus-visible:border-0 focus-visible:shadow-none"
          />
          <Button type="submit" size="icon" loading={asking !== null} disabled={!content} aria-label={t("team.talk.send")}>
            <SendHorizontal aria-hidden className="rtl:rotate-180" />
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** What a person wrote. */
function Said({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p dir="auto" className="max-w-[85%] rounded-2xl border bg-card px-4 py-2.5 text-start whitespace-pre-wrap">
        {text}
      </p>
    </div>
  );
}
