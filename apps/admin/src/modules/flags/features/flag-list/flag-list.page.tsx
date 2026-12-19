import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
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
import { type Flag, FLAG_LABELS, flagListQuery } from "../../shared/flags-query";

type Props = {
  /** The control for one flag, e.g. its switch. */
  control: (flag: Flag) => ReactNode;
};

/** Every feature flag the API knows. Admin only (the route and the API both check). */
export function FlagListPage({ control }: Props) {
  const locale = "en";
  const flags = useQuery(flagListQuery);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Feature flags</h1>
        <p className="text-sm text-muted-foreground">
          Switch features on or off for everyone, without a deploy. Every change is recorded.
        </p>
      </div>

      {flags.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(flags.error)}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={flags.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>Feature</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last changed</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {flags.isPending && <TableLoadingRows columns={3} />}
          {flags.data?.map((flag) => {
            // An API newer or older than this page can list a flag it has no text for: show its key.
            const label = (FLAG_LABELS as Partial<typeof FLAG_LABELS>)[flag.key] ?? {
              name: flag.key,
              description: "",
            };
            return (
              <TableRow key={flag.key}>
                <TableRowHeader>
                  <span className="block font-semibold">{label.name}</span>
                  {label.description && (
                    <span className="block max-w-prose text-sm text-muted-foreground">
                      {label.description}
                    </span>
                  )}
                </TableRowHeader>
                <TableCell>{control(flag)}</TableCell>
                <TableCell>
                  {flag.updatedAt ? dateFormat.format(new Date(flag.updatedAt)) : "Never"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}
