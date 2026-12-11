import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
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
import { type Flag, FLAG_LABELS, flagListQuery } from "../../shared/flags-query";

type Props = {
  /** The control for one flag, e.g. its switch. */
  control: (flag: Flag) => ReactNode;
};

/** Every feature flag the API knows. Admin only (the route and the API both check). */
export function FlagListPage({ control }: Props) {
  const { t, locale } = useT();
  const flags = useQuery(flagListQuery);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{t("flags.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("flags.description")}</p>
      </div>

      {flags.isError && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(flags.error))}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={flags.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("flags.column.flag")}</TableHead>
            <TableHead>{t("flags.column.status")}</TableHead>
            <TableHead>{t("flags.column.changed")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {flags.isPending && <TableLoadingRows columns={3} />}
          {flags.data?.map((flag) => (
            <TableRow key={flag.key}>
              <TableRowHeader>
                <span className="block font-semibold">{t(FLAG_LABELS[flag.key].name)}</span>
                <span className="block max-w-prose text-sm text-muted-foreground">{t(FLAG_LABELS[flag.key].description)}</span>
              </TableRowHeader>
              <TableCell>{control(flag)}</TableCell>
              <TableCell>{flag.updatedAt ? dateFormat.format(new Date(flag.updatedAt)) : t("flags.never")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
