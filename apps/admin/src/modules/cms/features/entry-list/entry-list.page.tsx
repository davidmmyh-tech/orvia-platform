import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvia/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
import { ENTRY_LABELS } from "../../shared/cms-labels";
import { entriesQuery } from "../../shared/cms-queries";
import type { ContentEntrySummary } from "../../shared/cms.service";

type Props = {
  /** The edit link for one entry. */
  editLink: (entry: ContentEntrySummary) => ReactNode;
  /** Shown under the list, e.g. the landing refreshes. */
  footer?: ReactNode;
};

/** Every CMS entry and whether its draft is live. Any signed-in staff member. */
export function EntryListPage({ editLink, footer }: Props) {
  const { t, locale } = useT();
  const entries = useQuery(entriesQuery);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  const statusOf = (entry: ContentEntrySummary) => {
    if (entry.publishedVersion === null) return <Badge variant="off">{t("cms.status.neverPublished")}</Badge>;
    if (entry.hasUnpublishedChanges) return <Badge variant="warn">{t("cms.status.unpublished")}</Badge>;
    return <Badge variant="ok">{t("cms.status.published")}</Badge>;
  };

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{t("cms.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("cms.description")}</p>
      </div>

      {entries.isError && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(entries.error))}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={entries.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("cms.column.entry")}</TableHead>
            <TableHead>{t("cms.column.status")}</TableHead>
            <TableHead>{t("cms.column.version")}</TableHead>
            <TableHead>{t("cms.column.updated")}</TableHead>
            <TableHead className="text-end">{t("cms.column.actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.isPending && <TableLoadingRows columns={5} />}
          {entries.data?.map((entry) => (
            <TableRow key={entry.key}>
              <TableRowHeader className="font-semibold">{t(ENTRY_LABELS[entry.key])}</TableRowHeader>
              <TableCell>{statusOf(entry)}</TableCell>
              <TableCell>{entry.publishedVersion ?? "—"}</TableCell>
              <TableCell>
                {entry.draftUpdatedByName
                  ? t("cms.savedBy", { time: dateFormat.format(new Date(entry.draftUpdatedAt)), name: entry.draftUpdatedByName })
                  : dateFormat.format(new Date(entry.draftUpdatedAt))}
              </TableCell>
              <TableCell className="text-end">{editLink(entry)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {footer}
    </section>
  );
}
