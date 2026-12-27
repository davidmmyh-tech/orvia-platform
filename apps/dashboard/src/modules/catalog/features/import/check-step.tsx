import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useT } from "@/lib/i18n";
import { formatMoney, localText } from "../../shared/catalog-rules";
import type { Catalog, ImportCheck, ImportProblem, Spec } from "../../shared/catalog.service";
import { Part } from "../../shared/parts";
import { useFieldLabel } from "./use-field-label";
import type { Import } from "./use-import";

/** What importing would do, before anything is added: how many, what is new, and what is left out and why. UI only. */
export function CheckStep({ flow, plan, catalog, specs }: { flow: Import; plan: ImportCheck; catalog: Catalog; specs: readonly Spec[] }) {
  const { t, locale } = useT();
  const number = new Intl.NumberFormat(locale);
  const money = (amount: number) => formatMoney(amount, catalog.currency, catalog.minorUnits, locale);

  return (
    <div className="space-y-6">
      <Part id="import-check" title={t("catalog.import.check.title")}>
        {plan.products > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("catalog.import.check.products")} value={number.format(plan.products)} hint={t("catalog.import.check.variants", { count: number.format(plan.variants) })} />
            <StatCard label={t("catalog.import.check.ready")} value={number.format(plan.ready)} />
            <StatCard label={t("catalog.import.check.drafts")} value={number.format(plan.products - plan.ready)} hint={plan.products > plan.ready ? t("catalog.import.check.drafts.hint") : undefined} />
            <StatCard label={t("catalog.import.check.leftOut")} value={number.format(plan.leftOut)} />
          </div>
        )}
        {plan.products === 0 && (
          <Alert variant="warning">
            <AlertDescription>{t("catalog.import.check.none")}</AlertDescription>
          </Alert>
        )}
        {plan.already > 0 && <p className="text-sm">{t("catalog.import.check.already", { count: number.format(plan.already) })}</p>}
        {plan.newCategories.length > 0 && <p className="text-sm">{t("catalog.import.check.newCategories", { names: new Intl.ListFormat(locale).format(plan.newCategories) })}</p>}

        {plan.sample.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">{t("catalog.import.check.sample")}</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("catalog.column.product")}</TableHead>
                  <TableHead>{t("catalog.column.price")}</TableHead>
                  <TableHead>{t("catalog.column.stock")}</TableHead>
                  <TableHead>{t("catalog.column.variants")}</TableHead>
                  <TableHead>{t("catalog.state.label")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plan.sample.map((product, at) => (
                  <TableRow key={at}>
                    <TableRowHeader>
                      <bdi>{localText(product.title, locale)}</bdi>
                    </TableRowHeader>
                    <TableCell className="tabular-nums">
                      {product.price === null ? "—" : money(product.salePrice ?? product.price)}
                      {product.salePrice !== null && product.price !== null && <s className="ms-2 text-muted-foreground">{money(product.price)}</s>}
                    </TableCell>
                    <TableCell className="tabular-nums">{product.stock === null ? "—" : number.format(product.stock)}</TableCell>
                    <TableCell className="tabular-nums">{number.format(product.variants)}</TableCell>
                    <TableCell>
                      <Badge variant={product.ready ? "ok" : "off"}>{t(product.ready ? "catalog.state.ready" : "catalog.state.draft")}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {plan.ready > 0 && (
          <div className="flex items-start gap-2.5">
            <Checkbox id="import-publish" className="mt-0.5" checked={flow.publish} onCheckedChange={(checked) => flow.setPublish(checked === true)} aria-describedby="import-publish-hint" />
            <div>
              <Label htmlFor="import-publish">{t("catalog.import.check.publish")}</Label>
              <p id="import-publish-hint" className="text-[13px] text-muted-foreground">
                {t("catalog.import.check.publish.hint")}
              </p>
            </div>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" onClick={flow.back}>
            {t("catalog.import.back")}
          </Button>
          {plan.products > 0 && <Button onClick={flow.start}>{t("catalog.import.check.submit", { count: number.format(plan.products) })}</Button>}
        </div>
      </Part>

      <Problems problems={plan.problems} total={plan.problemCount} specs={specs} />
    </div>
  );
}

/** What kept products out: the row, the field, why, and what the cell says. Nothing when all is well. */
export function Problems({ problems, total, specs }: { problems: readonly ImportProblem[]; total: number; specs: readonly Spec[] }) {
  const { t, locale } = useT();
  const label = useFieldLabel(specs);
  const number = new Intl.NumberFormat(locale);
  if (problems.length === 0) return null;
  /** The same rule reads differently on a SKU, on the product and on an option. */
  const why = ({ field, rule }: ImportProblem) => t(rule === "repeated" && (field === "sku" || field === "product") ? `catalog.import.rule.repeated.${field}` : `catalog.import.rule.${rule}`);
  return (
    <Part id="import-problems" title={t("catalog.import.problems.title")} intro={t("catalog.import.problems.intro")}>
      <div className="relative max-h-[28rem] overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("catalog.import.problems.line")}</TableHead>
              <TableHead>{t("catalog.import.problems.field")}</TableHead>
              <TableHead>{t("catalog.import.problems.what")}</TableHead>
              <TableHead>{t("catalog.import.problems.value")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {problems.map((problem, at) => (
              <TableRow key={at}>
                <TableCell className="tabular-nums">{problem.line === 0 ? t("catalog.import.problems.default") : number.format(problem.line)}</TableCell>
                <TableCell>{label(problem.field)}</TableCell>
                <TableCell>{why(problem)}</TableCell>
                <TableCell>
                  <span className="line-clamp-2 max-w-48 break-words text-muted-foreground">
                    <bdi>{problem.value || "—"}</bdi>
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {total > problems.length && <p className="text-[13px] text-muted-foreground">{t("catalog.import.problems.shown", { shown: number.format(problems.length), total: number.format(total) })}</p>}
    </Part>
  );
}
