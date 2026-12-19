import { directionOf } from "@orvistra/templates";
import type { ReactNode } from "react";
import type { Site } from "@/lib/site";

/** A store's document (docs/features/sites/templates.md): `<html>` in the store's own language and direction. */
export function StoreShell({ site, children }: { site: Site; children: ReactNode }) {
  return (
    <html lang={site.language} dir={directionOf(site.language)}>
      <body>{children}</body>
    </html>
  );
}
