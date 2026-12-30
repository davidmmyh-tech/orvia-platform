import { Button } from "@orvistra/ui/ui/button";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";

/**
 * Ways to start an empty chat (ai-and-chat.md, Chats): one for each thing the Team chat can hand
 * over, in the order of its kinds of work. Choosing one writes the message, for the person to
 * change and send. What staff have turned off is not offered; a new kind of work gets its line here.
 */
export function Starters({ onPick }: { onPick: (words: string) => void }) {
  const { t } = useT();
  const team = useFlag("agents");
  const media = useFlag("ai_media") && team;
  const videos = useFlag("ai_video") && team;
  const store = useFlag("sites");
  const pages = useFlag("site_pages") && store;
  const ways = [
    "ideas",
    ...(team ? (["campaign", "posts"] as const) : []),
    ...(media ? (["pictures"] as const) : []),
    ...(videos ? (["video"] as const) : []),
    ...(media ? (["model3d"] as const) : []),
    ...(store ? (["product", "site"] as const) : []),
    ...(pages ? (["page"] as const) : []),
  ] as const;
  return (
    <ul aria-label={t("chat.starters")} className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2">
      {ways.map((way) => (
        <li key={way}>
          <Button variant="outline" size="sm" className="rounded-full font-medium" onClick={() => onPick(t(`chat.starter.${way}.words`))}>
            {t(`chat.starter.${way}`)}
          </Button>
        </li>
      ))}
    </ul>
  );
}
