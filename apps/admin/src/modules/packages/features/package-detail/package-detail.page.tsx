import { errorText } from "@/lib/error-text";
import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { Table, TableBody, TableLoadingRows } from "@orvistra/ui/ui/table";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Controller, type FieldError } from "react-hook-form";
import { EditPricesDialog } from "../../shared/edit-prices.dialog";
import { orEmpty, Section, SectionButtons, Summary } from "../../shared/section";
import {
  LIMIT_LABELS,
  KIND_LABELS,
  missingLabel,
  STATUS_LABELS,
  STATUS_TONE,
} from "../../shared/package-labels";
import type { Package } from "../../shared/packages.service";
import { PriceTable } from "../../shared/price-table";
import { LIMIT_KEYS, limitText, MAX_FEATURES } from "./package-detail.schema";
import { type SectionId, usePackageDetail } from "./use-package-detail";

type Props = {
  packageId: string;
  back: ReactNode;
  /** Publish, archive, restore or delete, for the package's status. */
  statusActions: (pkg: Package) => ReactNode;
};

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const MARKETING_HINT =
  "The AI team, its plans and tasks, and connecting and posting to social channels. Off with no websites covered: the package sells nothing and cannot be published. Off with websites covered: a website package.";
const OWN_DOMAIN_HINT =
  "Every published store of the account may open at a domain its owner has, such as www.theirbrand.com. Off: stores stay at their Orvistra address, and a domain connected before sends visitors there.";
const WEBSITES_HINT =
  "How many workspaces can switch their website on with no website slot. 0: every website is a paid slot.";
const CUSTOM_DESIGNS_HINT = "Custom designs the account may have for free, given once: the first time it pays for a package that includes any. 0 for none.";

/** One package: its details, limits, landing card, prices and versions. Staff admins only (the route and the API check). */
export function PackageDetailPage({ packageId, back, statusActions }: Props) {
  const { pkg, open, edit, details, limits, card, features } = usePackageDetail(packageId);

  if (pkg.isError) {
    return (
      <div className="space-y-4">
        {back}
        <Alert variant="destructive">
          <AlertDescription>{errorText(pkg.error)}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!pkg.data) {
    return (
      <Table aria-busy>
        <TableBody>
          <TableLoadingRows columns={3} />
        </TableBody>
      </Table>
    );
  }

  const data = pkg.data;
  const archived = data.status === "archived";
  const sectionProps = (id: SectionId) => ({
    open: open === id,
    locked: archived || (open !== null && open !== id),
    onEdit: () => edit(id),
  });
  const detailErrors = details.form.formState.errors;
  const limitErrors = limits.form.formState.errors;
  const cardErrors = card.form.formState.errors;

  return (
    <section className="space-y-6">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-semibold">{data.name.en || data.key}</h1>
            <Badge variant={STATUS_TONE[data.status]}>{STATUS_LABELS[data.status]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            <bdi dir="ltr">{data.key}</bdi>
            {` · version ${String(data.currentVersion)}`}
            {data.replacement && ` · subscribers move to ${data.replacement.key} at renewal`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">{statusActions(data)}</div>
      </div>

      {data.status !== "archived" && data.missing.length > 0 && (
        <Alert>
          <AlertTitle>
            {data.status === "draft" ? "Before you can publish" : "Still missing"}
          </AlertTitle>
          <AlertDescription>{data.missing.map(missingLabel).join(", ")}.</AlertDescription>
        </Alert>
      )}
      {data.status === "active" && (
        <Alert>
          <AlertDescription>
            Saving details, limits or prices makes a new version, live at once on the landing and
            for new subscribers; current subscribers keep theirs until renewal. The landing card
            saves in place.
          </AlertDescription>
        </Alert>
      )}
      {archived && (
        <Alert>
          <AlertDescription>Archived packages can't be changed. Restore it first.</AlertDescription>
        </Alert>
      )}

      <Section
        title="Details"
        {...sectionProps("details")}
        summary={
          <Summary
            rows={[
              ["Name in English", orEmpty(data.name.en)],
              [
                "Name in Arabic",
                <bdi key="ar" dir="rtl" lang="ar">
                  {orEmpty(data.name.ar)}
                </bdi>,
              ],
              ["Description in English", orEmpty(data.description.en)],
              [
                "Description in Arabic",
                <bdi key="ar" dir="rtl" lang="ar">
                  {orEmpty(data.description.ar)}
                </bdi>,
              ],
            ]}
          />
        }
      >
        <form className="space-y-4" onSubmit={details.submit} noValidate>
          <FormError error={detailErrors.root} />
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              id="details-name-en"
              label="Name in English"
              error={detailErrors.name?.en}
              {...details.form.register("name.en")}
            />
            <TextField
              id="details-name-ar"
              label="Name in Arabic"
              dir="rtl"
              lang="ar"
              error={detailErrors.name?.ar}
              {...details.form.register("name.ar")}
            />
            <TextField
              id="details-description-en"
              label="Description in English"
              error={detailErrors.description?.en}
              {...details.form.register("description.en")}
            />
            <TextField
              id="details-description-ar"
              label="Description in Arabic"
              dir="rtl"
              lang="ar"
              error={detailErrors.description?.ar}
              {...details.form.register("description.ar")}
            />
          </div>
          <SectionButtons pending={details.pending} onCancel={details.cancel} />
        </form>
      </Section>

      <Section
        title="Limits and AI credits"
        {...sectionProps("limits")}
        summary={
          <Summary
            rows={[
              ...LIMIT_KEYS.map((key): [string, ReactNode] => [
                LIMIT_LABELS[key],
                limitText(data.limits[key]),
              ]),
              [
                "Unused credits",
                data.rollover.enabled
                  ? `Roll over, up to ${(data.rollover.cap ?? 0).toLocaleString("en")}`
                  : "Don't roll over",
              ],
              ["Websites covered", data.websitesCovered.toLocaleString("en")],
              ["Marketing team", data.includesMarketing ? "Included" : "Not included"],
              ["A store's own domain", data.includesOwnDomain ? "Included" : "Not included"],
              ["Free custom designs", data.customDesigns === 0 ? "None" : `${data.customDesigns}, once per account`],
              ["Kind", KIND_LABELS[data.kind]],
            ]}
          />
        }
      >
        <form className="space-y-5" onSubmit={limits.submit} noValidate>
          <FormError error={limitErrors.root} />
          <p className="text-sm text-muted-foreground">
            Users counts members and pending invites. Storage is for the whole account, across its
            workspaces. Limits are always enforced; add-ons and staff overrides apply on top.
          </p>
          {LIMIT_KEYS.map((key) => {
            const id = `limit-${key}`;
            const error = limitErrors[key]?.max as FieldError | undefined;
            return (
              <div key={key} className="grid items-start gap-3 sm:grid-cols-[12rem_1fr]">
                <Controller
                  control={limits.form.control}
                  name={`${key}.unlimited`}
                  render={({ field }) => (
                    <div className="flex items-center gap-3 pt-2">
                      <Switch
                        id={`${id}-unlimited`}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                      <Label htmlFor={`${id}-unlimited`}>{`${LIMIT_LABELS[key]}: unlimited`}</Label>
                    </div>
                  )}
                />
                <Field id={id} label={`${LIMIT_LABELS[key]}: most allowed`} error={error}>
                  <Input
                    inputMode="numeric"
                    dir="ltr"
                    className="max-w-40"
                    disabled={limits.form.watch(`${key}.unlimited`)}
                    {...fieldAria(id, { error })}
                    {...limits.form.register(`${key}.max`)}
                  />
                </Field>
              </div>
            );
          })}
          <div className="grid items-start gap-3 sm:grid-cols-[12rem_1fr]">
            <Controller
              control={limits.form.control}
              name="rollover.enabled"
              render={({ field }) => (
                <div className="space-y-1 pt-2">
                  <div className="flex items-center gap-3">
                    <Switch
                      id="rollover-enabled"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      aria-describedby={
                        limitErrors.rollover?.enabled ? "rollover-enabled-error" : undefined
                      }
                    />
                    <Label htmlFor="rollover-enabled">Roll over unused credits</Label>
                  </div>
                  {limitErrors.rollover?.enabled && (
                    <p id="rollover-enabled-error" className="text-[13px] font-semibold text-error">
                      {limitErrors.rollover.enabled.message}
                    </p>
                  )}
                </div>
              )}
            />
            <Field
              id="rollover-cap"
              label="Most credits rolled over"
              error={limitErrors.rollover?.cap}
            >
              <Input
                inputMode="numeric"
                dir="ltr"
                className="max-w-40"
                disabled={!limits.form.watch("rollover.enabled")}
                {...fieldAria("rollover-cap", { error: limitErrors.rollover?.cap })}
                {...limits.form.register("rollover.cap")}
              />
            </Field>
          </div>
          <Field
            id="websites-covered"
            label="Websites covered"
            hint={WEBSITES_HINT}
            error={limitErrors.websitesCovered}
          >
            <Input
              inputMode="numeric"
              dir="ltr"
              className="max-w-40"
              {...fieldAria("websites-covered", {
                hint: WEBSITES_HINT,
                error: limitErrors.websitesCovered,
              })}
              {...limits.form.register("websitesCovered")}
            />
          </Field>
          <Field id="custom-designs" label="Free custom designs" hint={CUSTOM_DESIGNS_HINT} error={limitErrors.customDesigns}>
            <Input
              inputMode="numeric"
              dir="ltr"
              className="max-w-40"
              {...fieldAria("custom-designs", { hint: CUSTOM_DESIGNS_HINT, error: limitErrors.customDesigns })}
              {...limits.form.register("customDesigns")}
            />
          </Field>
          <Controller
            control={limits.form.control}
            name="includesMarketing"
            render={({ field }) => (
              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  <Switch id="includes-marketing" checked={field.value} onCheckedChange={field.onChange} aria-describedby="includes-marketing-hint" />
                  <Label htmlFor="includes-marketing">Includes the marketing team</Label>
                </div>
                <p id="includes-marketing-hint" className="text-sm text-muted-foreground">{MARKETING_HINT}</p>
              </div>
            )}
          />
          <Controller
            control={limits.form.control}
            name="includesOwnDomain"
            render={({ field }) => (
              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  <Switch id="includes-own-domain" checked={field.value} onCheckedChange={field.onChange} aria-describedby="includes-own-domain-hint" />
                  <Label htmlFor="includes-own-domain">Includes a store's own domain</Label>
                </div>
                <p id="includes-own-domain-hint" className="text-sm text-muted-foreground">{OWN_DOMAIN_HINT}</p>
              </div>
            )}
          />
          <SectionButtons pending={limits.pending} onCancel={limits.cancel} />
        </form>
      </Section>

      <Section
        title="Landing card"
        {...sectionProps("card")}
        summary={
          <Summary
            rows={[
              [
                "Features",
                data.card.features.length ? (
                  <ul key="features" className="space-y-1">
                    {data.card.features.map((feature, index) => (
                      <li key={index}>
                        {feature.en}
                        {" · "}
                        <bdi dir="rtl" lang="ar">
                          {feature.ar}
                        </bdi>
                      </li>
                    ))}
                  </ul>
                ) : (
                  orEmpty("")
                ),
              ],
              ["Button in English", orEmpty(data.card.cta.en)],
              [
                "Button in Arabic",
                <bdi key="ar" dir="rtl" lang="ar">
                  {orEmpty(data.card.cta.ar)}
                </bdi>,
              ],
              ["Most popular", data.card.highlighted ? "Yes, shows the badge" : "No"],
            ]}
          />
        }
      >
        <form className="space-y-5" onSubmit={card.submit} noValidate>
          <FormError error={cardErrors.root} />
          <p className="text-sm text-muted-foreground">
            What the landing's pricing card says around this package's name and prices.
          </p>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Features</legend>
            {features.rows.length === 0 && (
              <p className="text-sm text-muted-foreground">No extra lines. The card already lists what the package includes, from its limits and options.</p>
            )}
            <ul className="space-y-2">
              {features.rows.map((row, index) => {
                const errors = cardErrors.features?.[index];
                if (features.editing === index) {
                  return (
                    <li key={row.id} className="space-y-3 rounded-md border border-primary p-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        <TextField
                          id={`feature-${String(index)}-en`}
                          label={`Feature ${String(index + 1)} in English`}
                          error={errors?.en}
                          {...card.form.register(`features.${index}.en`)}
                        />
                        <TextField
                          id={`feature-${String(index)}-ar`}
                          label={`Feature ${String(index + 1)} in Arabic`}
                          dir="rtl"
                          lang="ar"
                          error={errors?.ar}
                          {...card.form.register(`features.${index}.ar`)}
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void features.done()}
                        >
                          Done
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => features.remove(index)}
                        >
                          <Trash2 aria-hidden />
                          Remove
                        </Button>
                      </div>
                    </li>
                  );
                }
                const value = card.form.getValues(`features.${index}`);
                return (
                  <li
                    key={row.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 ps-3 text-sm ${errors ? "border-error" : ""}`}
                  >
                    <span>
                      {value.en || <span className="text-muted-foreground italic">Empty</span>}
                      {value.ar && (
                        <>
                          {" · "}
                          <bdi dir="rtl" lang="ar">
                            {value.ar}
                          </bdi>
                        </>
                      )}
                    </span>
                    <span className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move feature ${String(index + 1)} up`}
                        disabled={index === 0 || features.editing !== null}
                        onClick={() => features.move(index, -1)}
                      >
                        <ArrowUp aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move feature ${String(index + 1)} down`}
                        disabled={index === features.rows.length - 1 || features.editing !== null}
                        onClick={() => features.move(index, 1)}
                      >
                        <ArrowDown aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Edit feature ${String(index + 1)}`}
                        disabled={features.editing !== null}
                        onClick={() => features.edit(index)}
                      >
                        <Pencil aria-hidden />
                        Edit
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
            {cardErrors.features?.root?.message || cardErrors.features?.message ? (
              <p className="text-[13px] font-semibold text-error">
                {cardErrors.features.root?.message ?? cardErrors.features.message}
              </p>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={features.editing !== null || features.rows.length >= MAX_FEATURES}
              onClick={features.add}
            >
              <Plus aria-hidden />
              Add feature
            </Button>
          </fieldset>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              id="card-cta-en"
              label="Button in English"
              error={cardErrors.cta?.en}
              {...card.form.register("cta.en")}
            />
            <TextField
              id="card-cta-ar"
              label="Button in Arabic"
              dir="rtl"
              lang="ar"
              error={cardErrors.cta?.ar}
              {...card.form.register("cta.ar")}
            />
          </div>
          <Controller
            control={card.form.control}
            name="highlighted"
            render={({ field }) => (
              <div className="flex items-center gap-3">
                <Switch
                  id="card-highlighted"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
                <Label htmlFor="card-highlighted">Most popular (shows the section's badge)</Label>
              </div>
            )}
          />
          <SectionButtons pending={card.pending} onCancel={card.cancel} />
        </form>
      </Section>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">Prices</CardTitle>
          {!archived && <EditPricesDialog pkg={data} />}
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The final amounts customers pay, in EGP, per billing period.
          </p>
          <PriceTable prices={data.prices} caption="Prices" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Versions</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm">
            {data.versions.map((version) => (
              <li
                key={version.version}
              >{`Version ${String(version.version)} · ${dateTime.format(new Date(version.savedAt))} · ${version.savedBy ?? "Unknown"}`}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
