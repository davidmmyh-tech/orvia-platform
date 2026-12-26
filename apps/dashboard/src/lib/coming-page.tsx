import { Badge } from "@orvistra/ui/ui/badge";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { type MessageKey, useT } from "./i18n";

/**
 * The page of something not built yet, marked "Soon" in the side menu: what is coming in a few
 * points, that nothing of it works today, and the way to what helps now. It reads and sends
 * nothing. `children` sit under the heading (the marketplaces' own cards). Used by any module with something coming.
 */
export function ComingPage({ title, intro, points, now, link, children }: { title: MessageKey; intro: MessageKey; points: ReadonlyArray<{ title: MessageKey; body: MessageKey; icon: LucideIcon }>; now: MessageKey; link: ReactNode; children?: ReactNode }) {
  const { t } = useT();
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-semibold">{t(title)}</h1>
          <Badge variant="off">{t("nav.soon")}</Badge>
        </div>
        <p className="max-w-prose text-muted-foreground">{t(intro)}</p>
      </header>
      {children}
      <Card>
        <CardContent className="space-y-5 pt-6">
          <ul className="space-y-4">
            {points.map(({ title: pointTitle, body, icon: Icon }) => (
              <li key={pointTitle} className="flex items-start gap-3">
                <Icon aria-hidden className="mt-0.5 size-[18px] shrink-0 text-brand-text" />
                <div className="space-y-1">
                  <p className="font-medium">{t(pointTitle)}</p>
                  <p className="max-w-prose text-sm text-muted-foreground">{t(body)}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="max-w-prose text-sm text-muted-foreground">{t(now)}</p>
          {link}
        </CardContent>
      </Card>
    </div>
  );
}
