import { Badge } from "@orvistra/ui/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { REQUIRED_SECTIONS } from "../../shared/brief-options";
import type { BriefSection } from "../../shared/brief.service";

/**
 * One section of the brief: its title, its completion mark, and either its locked summary or its
 * form (`children`). `action` is the button that opens it.
 */
export function SectionCard({
  section,
  done,
  draft = false,
  action,
  children,
}: {
  section: BriefSection;
  done: boolean;
  draft?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useT();
  const titleId = `brief-${section}-title`;
  return (
    <section aria-labelledby={titleId}>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>
              <h2 id={titleId} className="text-lg font-semibold">
                {t(`brief.section.${section}`)}
              </h2>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
              <Badge variant={done ? "ok" : "off"}>{t(done ? "brief.done" : "brief.todo")}</Badge>
              <span>{t(REQUIRED_SECTIONS.includes(section) ? "brief.required" : "brief.optional")}</span>
              {draft && <Badge variant="warn">{t("brief.draft")}</Badge>}
            </div>
          </div>
          {action}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  );
}
