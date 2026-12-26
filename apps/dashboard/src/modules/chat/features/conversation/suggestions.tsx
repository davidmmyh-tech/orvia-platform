import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Lightbulb, X } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { suggestionsQuery } from "../../shared/chat-queries";
import { putAside, suggestionId, suggestionName } from "./suggestion-rules";

/** What the person put aside in this browser, per workspace. */
const keyOf = (workspaceId: string) => `orvistra.chat.suggestions-aside.${workspaceId}`;
const readAside = (workspaceId: string): string[] => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(keyOf(workspaceId)) ?? "[]");
    return Array.isArray(kept) ? kept.filter((each) => typeof each === "string") : [];
  } catch {
    return [];
  }
};

/**
 * What a new chat suggests before it is asked (ai-and-chat.md, Suggestions): a fact of the
 * business and what to do about it. Choosing one writes the message, for the person to change and
 * send. Nothing while it loads or when it could not be read: the chat is whole without it.
 */
export function Suggestions({ workspaceId, onPick }: { workspaceId: string; onPick: (words: string) => void }) {
  const { t, locale } = useT();
  const found = useQuery(suggestionsQuery(workspaceId)).data ?? [];
  const [aside, setAside] = useState(() => readAside(workspaceId));
  const shown = found.filter((each) => !aside.includes(suggestionId(each)));
  if (shown.length === 0) return null;
  const drop = (id: string) => {
    const next = putAside(aside, id);
    setAside(next);
    try {
      localStorage.setItem(keyOf(workspaceId), JSON.stringify(next));
    } catch {
      // Put aside for this visit only.
    }
  };
  return (
    <section aria-labelledby="chat-suggestions" className="mx-auto mb-5 w-full max-w-3xl space-y-2">
      <h3 id="chat-suggestions" className="text-[13px] font-semibold text-muted-foreground">
        {t("chat.suggest.title")}
      </h3>
      <ul className="space-y-2">
        {shown.map((each) => {
          const name = suggestionName(each, locale);
          const date = each.at ? new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(new Date(each.at)) : "";
          const fact = t(`chat.suggest.${each.kind}`, { name, date });
          return (
            <li key={suggestionId(each)} className="flex items-center gap-3 rounded-xl border border-border bg-background py-2 ps-4 pe-2">
              <Lightbulb aria-hidden className="size-4 shrink-0 text-brand-text" />
              <p className="min-w-0 flex-1 text-sm">
                {fact}
              </p>
              <Button variant="outline" size="sm" aria-label={t("chat.suggest.do.named", { what: fact })} onClick={() => onPick(t(`chat.suggest.${each.kind}.words`, { name, date }))}>
                {t("chat.suggest.do")}
              </Button>
              <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={t("chat.suggest.drop", { what: fact })} onClick={() => drop(suggestionId(each))}>
                <X aria-hidden />
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
