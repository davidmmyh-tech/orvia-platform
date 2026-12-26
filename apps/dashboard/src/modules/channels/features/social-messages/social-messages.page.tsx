import { Badge } from "@orvistra/ui/ui/badge";
import { Clock, Inbox, Reply } from "lucide-react";
import type { ReactNode } from "react";
import { ComingPage } from "@/lib/coming-page";
import { useT } from "@/lib/i18n";
import facebookLogo from "./logos/facebook.svg";
import instagramLogo from "./logos/instagram.svg";
import whatsappLogo from "./logos/whatsapp.svg";

/** The apps named as examples (the owner's choice, 2026-12-26), by their own names, which are not translated, each with its own logo (`logos/SOURCES.md`). */
const APPS: ReadonlyArray<{ id: string; name: string; logo: string }> = [
  { id: "facebook", name: "Facebook", logo: facebookLogo },
  { id: "instagram", name: "Instagram", logo: instagramLogo },
  { id: "whatsapp", name: "WhatsApp", logo: whatsappLogo },
];

const POINTS = [
  { title: "channels.messages.one.title", body: "channels.messages.one.body", icon: Inbox },
  { title: "channels.messages.reply.title", body: "channels.messages.reply.body", icon: Reply },
  { title: "channels.messages.waiting.title", body: "channels.messages.waiting.body", icon: Clock },
] as const;

/**
 * Reading and answering the messages people send on social (the owner's decision, 2026-12-26): not
 * built yet. The page says what is coming and that nothing is read or sent today. Apart from the
 * store's own messages (sites/messages.md), which work.
 */
export function SocialMessagesPage({ channelsLink }: { channelsLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  return (
    <ComingPage title="channels.messages.title" intro="channels.messages.intro" points={POINTS} now="channels.messages.now" link={channelsLink?.(t("channels.messages.channels"))}>
      <ul aria-label={t("channels.messages.list")} className="grid gap-3 sm:grid-cols-3">
        {APPS.map((app) => (
          <li key={app.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-4">
            <span className="flex min-w-0 items-center gap-3">
              {/* The logo is a mark alone: the name beside it says it. A white ground in both themes, as on the marketplaces' page. */}
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-white">
                <img src={app.logo} alt="" className="size-7 object-contain" />
              </span>
              <span className="truncate font-medium">{app.name}</span>
            </span>
            <Badge variant="off">{t("nav.soon")}</Badge>
          </li>
        ))}
      </ul>
    </ComingPage>
  );
}
