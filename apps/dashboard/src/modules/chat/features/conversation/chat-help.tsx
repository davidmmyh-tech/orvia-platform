import { Button } from "@orvistra/ui/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@orvistra/ui/ui/popover";
import { CircleHelp, Clapperboard, Image, Megaphone, PenLine, Search, Store } from "lucide-react";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";

/**
 * The question button of the chat (ai-and-chat.md, Chats): in brief, what can be asked for here.
 * Fixed words, so it costs nothing to open; what staff have turned off is not told. It says what
 * `MAKES_NOTE` in the API tells the Team chat, and changes with it.
 */
export function ChatHelp() {
  const { t } = useT();
  const videos = useFlag("ai_video");
  const store = useFlag("sites");
  const can = [
    { key: "campaign", Icon: Megaphone },
    { key: "write", Icon: PenLine },
    { key: "pictures", Icon: Image },
    ...(videos ? [{ key: "video", Icon: Clapperboard } as const] : []),
    ...(store ? [{ key: "store", Icon: Store } as const] : []),
    { key: "look", Icon: Search },
  ] as const;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon-sm" className="rounded-full" aria-label={t("chat.help.title")}>
          <CircleHelp aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-labelledby="chat-help-title" className="max-h-(--radix-popover-content-available-height) w-[min(24rem,calc(100vw-2rem))] space-y-4 overflow-y-auto">
        <h2 id="chat-help-title" className="text-base font-semibold">
          {t("chat.help.title")}
        </h2>
        <ul className="space-y-3">
          {can.map(({ key, Icon }) => (
            <li key={key} className="flex gap-3">
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-text" />
              <div className="text-sm">
                <p className="font-medium">{t(`chat.help.${key}`)}</p>
                <p className="text-muted-foreground">{t(`chat.help.${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t border-border pt-3 text-[13px] text-muted-foreground">{t("chat.help.note")}</p>
      </PopoverContent>
    </Popover>
  );
}
