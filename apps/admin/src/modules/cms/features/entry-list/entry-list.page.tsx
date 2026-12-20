import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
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
  const locale = "en";
  const entries = useQuery(entriesQuery);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  const statusOf = (entry: ContentEntrySummary) => {
    if (entry.publishedVersion === null) return <Badge variant="off">Never published</Badge>;
    if (entry.hasUnpublishedChanges) return <Badge variant="warn">Unpublished changes</Badge>;
    return <Badge variant="ok">Published</Badge>;
  };

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Content</h1>
        <p className="text-sm text-muted-foreground">Edit the contact and legal pages. Pricing is edited under Packages; the home page's own words change with a release. Changes go live when you publish them.</p>
      </div>

      {entries.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(entries.error)}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={entries.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>Page</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Live version</TableHead>
            <TableHead>Draft saved</TableHead>
            <TableHead className="text-end">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.isPending && <TableLoadingRows columns={5} />}
          {entries.data?.map((entry) => (
            <TableRow key={entry.key}>
              <TableRowHeader className="font-semibold">{ENTRY_LABELS[entry.key]}</TableRowHeader>
              <TableCell>{statusOf(entry)}</TableCell>
              <TableCell>{entry.publishedVersion ?? "—"}</TableCell>
              <TableCell>
                {entry.draftUpdatedByName
                  ? `${dateFormat.format(new Date(entry.draftUpdatedAt))} by ${entry.draftUpdatedByName}`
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
