import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { ChevronDown } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney } from "../../shared/catalog-rules";
import { formatCount, formatShare } from "../../shared/order-rules";
import type { RevenueLine, RevenueNumbers } from "../../shared/orders.service";

const COLUMNS = ["orders", "received", "delivered", "paid", "average", "visits", "conversion", "refused"] as const;

/** The report's lines: a row per channel, search, direct or typed sales; a channel's posts open under it. UI only. */
export function LinesTable({ label, lines, currency, minorUnits }: { label: string; lines: readonly RevenueLine[]; currency: string; minorUnits: number }) {
  const { t } = useT();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) => setOpen((now) => new Set(now.has(key) ? [...now].filter((each) => each !== key) : [...now, key]));
  const cells = (numbers: RevenueNumbers) => <NumberCells numbers={numbers} currency={currency} minorUnits={minorUnits} />;
  return (
    <Table aria-label={label} density="compact">
      <TableHeader>
        <TableRow>
          <TableHead>{t("revenue.col.from")}</TableHead>
          {COLUMNS.map((column) => (
            <TableHead key={column} className="text-end whitespace-nowrap">
              {t(`revenue.col.${column}`)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => {
          const key = `${line.origin}-${line.channel ?? "none"}`;
          const opened = open.has(key);
          return (
            <Fragment key={key}>
              <TableRow>
                <TableRowHeader>
                  <span className="flex flex-wrap items-center gap-2">
                    <LineName line={line} />
                    {line.posts.length > 0 && (
                      <Button type="button" variant="ghost" size="sm" aria-expanded={opened} onClick={() => toggle(key)}>
                        {t("revenue.byPost")}
                        <ChevronDown aria-hidden className={opened ? "rotate-180" : undefined} />
                      </Button>
                    )}
                  </span>
                </TableRowHeader>
                {cells(line.numbers)}
              </TableRow>
              {opened &&
                line.posts.map((post) => (
                  <TableRow key={post.postId ?? "unknown"}>
                    <TableRowHeader className="max-w-72 ps-8 font-normal">
                      <PostName post={post} />
                    </TableRowHeader>
                    {cells(post.numbers)}
                  </TableRow>
                ))}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** A typed sale always says so: it is the merchant's word, not something that was measured. */
function LineName({ line }: { line: RevenueLine }): ReactNode {
  const { t } = useT();
  const channel = line.channel && t(`brief.channel.${line.channel}`);
  if (line.origin !== "typed") return <span className="font-medium">{channel ?? t(line.origin === "search" ? "revenue.from.search" : "revenue.from.direct")}</span>;
  return (
    <>
      {channel && <span className="font-medium">{channel}</span>}
      <Badge variant="info">{t("revenue.from.typed")}</Badge>
    </>
  );
}

function PostName({ post }: { post: RevenueLine["posts"][number] }) {
  const { t } = useT();
  if (!post.postId) return <span className="text-muted-foreground">{t("revenue.postUnknown")}</span>;
  const words = <bdi>{post.caption || t("revenue.postNoWords")}</bdi>;
  return post.url ? (
    <a href={post.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
      {words}
    </a>
  ) : (
    words
  );
}

function NumberCells({ numbers, currency, minorUnits }: { numbers: RevenueNumbers; currency: string; minorUnits: number }) {
  const { t, locale } = useT();
  const money = (amount: number | null) => (amount === null ? "—" : formatMoney(amount, currency, minorUnits, locale));
  const share = (value: number | null) => (value === null ? "—" : formatShare(value, locale));
  const shown: Record<(typeof COLUMNS)[number], string> = {
    orders: formatCount(numbers.orders, locale),
    received: money(numbers.received),
    delivered: money(numbers.delivered),
    paid: money(numbers.paid),
    average: money(numbers.averageOrder),
    visits: numbers.visits === null ? "—" : formatCount(numbers.visits, locale),
    conversion: share(numbers.conversion),
    refused: numbers.refusedShare === null ? "—" : t("revenue.refused.of", { count: formatCount(numbers.refused, locale), share: share(numbers.refusedShare) }),
  };
  return COLUMNS.map((column) => (
    <TableCell key={column} className="text-end whitespace-nowrap tabular-nums">
      {shown[column]}
    </TableCell>
  ));
}
