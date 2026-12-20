import { errorText } from "@/lib/error-text";
import { formatMoney } from "@orvistra/content/billing";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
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
import { ArrowDown, ArrowUp } from "lucide-react";
import type { ReactNode } from "react";
import { KIND_LABELS, KIND_TONE, REGION_LABELS, STATUS_LABELS, STATUS_TONE } from "../../shared/package-labels";
import type { Package } from "../../shared/packages.service";
import { usePackageList } from "./use-package-list";

type Props = {
  /** The package's name, linked to its page. */
  packageLink: (pkg: Package, children: ReactNode) => ReactNode;
  /** New package and VAT notes. */
  actions: ReactNode;
};

/** The lowest price in a region, for the list. */
function fromPrice(pkg: Package, region: "egypt" | "global"): string {
  const prices = pkg.prices.filter((p) => p.region === region);
  if (prices.length === 0) return "—";
  const lowest = prices.reduce((a, b) => (b.amount < a.amount ? b : a));
  return formatMoney(lowest.amount, lowest.currency, "en");
}

/** Every package in the order customers see them. Staff admins only (the route and the API check). */
export function PackageListPage({ packageLink, actions }: Props) {
  const { packages, move, moving, moveError } = usePackageList();
  const list = packages.data ?? [];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">Packages</h1>
          <p className="text-sm text-muted-foreground">
            What customers can subscribe to, and everything the landing's pricing section shows.
            Active packages appear there in this order.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>

      {packages.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(packages.error)}</AlertDescription>
        </Alert>
      )}
      {moveError != null && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(moveError)}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={packages.isPending}>
        <TableHeader>
          <TableRow>
            <TableHead>Package</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Kind</TableHead>
            <TableHead>{`From, ${REGION_LABELS.egypt}`}</TableHead>
            <TableHead>{`From, ${REGION_LABELS.global}`}</TableHead>
            <TableHead>Version</TableHead>
            <TableHead>
              <span className="sr-only">Order</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {packages.isPending && <TableLoadingRows columns={7} />}
          {packages.isSuccess && list.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-muted-foreground">
                No packages yet. Create one to start.
              </TableCell>
            </TableRow>
          )}
          {list.map((pkg, index) => (
            <TableRow key={pkg.id}>
              <TableRowHeader>
                <span className="block font-semibold">
                  {packageLink(pkg, pkg.name.en || pkg.key)}
                </span>
                <bdi dir="ltr" className="block text-sm text-muted-foreground">
                  {pkg.key}
                </bdi>
              </TableRowHeader>
              <TableCell>
                <Badge variant={STATUS_TONE[pkg.status]}>{STATUS_LABELS[pkg.status]}</Badge>
              </TableCell>
              <TableCell>
                <Badge variant={KIND_TONE[pkg.kind]}>{KIND_LABELS[pkg.kind]}</Badge>
              </TableCell>
              <TableCell>{fromPrice(pkg, "egypt")}</TableCell>
              <TableCell>{fromPrice(pkg, "global")}</TableCell>
              <TableCell>{pkg.currentVersion}</TableCell>
              <TableCell>
                <div className="flex justify-end">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${pkg.key} up`}
                    disabled={moving || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${pkg.key} down`}
                    disabled={moving || index === list.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
