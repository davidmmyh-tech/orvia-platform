import { Button } from "@orvia/ui/ui/button";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

/** A workspace's first page. Its content grows with the team module. */
export function WorkspaceHomePage({ name, prompt }: { name: string; prompt?: ReactNode }) {
  const { t } = useT();
  return (
    <section className="space-y-4">
      <h1 className="font-display text-2xl font-semibold">{name}</h1>
      <p className="max-w-prose text-muted-foreground">{t("workspace.home.intro", { name })}</p>
      {prompt}
      <Button asChild variant="outline">
        <Link to="/approvals">{t("workspace.home.approvals")}</Link>
      </Button>
    </section>
  );
}
