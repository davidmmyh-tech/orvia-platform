import { errorText } from "@/lib/error-text";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { Table, TableBody, TableLoadingRows } from "@orvistra/ui/ui/table";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { type Control, Controller, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { LimitFields } from "../../shared/limit-fields";
import { LIMIT_LABELS } from "../../shared/package-labels";
import { orEmpty, Section, SectionButtons, Summary } from "../../shared/section";
import { LIMIT_KEYS, limitText, MAX_DAYS, MAX_FEATURES } from "./trial-settings.schema";
import { type SectionId, useTrialSettings } from "./use-trial-settings";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const ar = (text: string) => (
  <bdi dir="rtl" lang="ar">
    {orEmpty(text)}
  </bdi>
);

/**
 * The free trial (billing/trial-and-limits.md): on or off, days, limits and its landing card, one
 * section at a time; and the numbers to watch. Staff admins only (the route and the API check).
 */
export function TrialSettingsPage({ back }: { back: ReactNode }) {
  const page = useTrialSettings();
  const { state, saved, open, edit } = page;

  if (state.isError) {
    return (
      <div className="space-y-4">
        {back}
        <Alert variant="destructive">
          <AlertDescription>{errorText(state.error)}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!state.data) {
    return (
      <Table aria-busy>
        <TableBody>
          <TableLoadingRows columns={3} />
        </TableBody>
      </Table>
    );
  }
  const data = state.data;
  const sectionProps = (id: SectionId) => ({
    open: open === id,
    locked: open !== null && open !== id,
    onEdit: () => edit(id),
  });

  return (
    <section className="space-y-6">
      {back}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl font-semibold">Free trial</h1>
          <Badge variant={saved?.enabled ? "ok" : "off"}>{saved?.enabled ? "On" : "Off"}</Badge>
          {data.onLanding && <Badge variant="info">On the landing</Badge>}
        </div>
        {saved && (
          <p className="text-sm text-muted-foreground">{`Last saved ${dateTime.format(new Date(saved.updatedAt))}${saved.updatedBy ? ` by ${saved.updatedBy}` : ""}`}</p>
        )}
      </div>
      <Alert>
        <AlertDescription>
          Every account gets the trial once, at its first sign-in. Accounts that signed in while it
          was off get it when it is turned on. Changes apply to running trials too: they take the
          new limits, their end moves by the change in days, and this month&apos;s AI credits by the
          change in allowance. A trial whose new end has passed ends now. Staff can move one
          account&apos;s end from its page.
        </AlertDescription>
      </Alert>

      <Numbers running={data.running} ended={data.endedWithoutPlan} refusals={data.refusals} />

      {saved ? (
        <>
          <Section
            title="Trial"
            {...sectionProps("trial")}
            summary={
              <Summary
                rows={[
                  [
                    "New accounts",
                    saved.enabled ? "Get a trial at their first sign-in" : "Get no trial",
                  ],
                  ["Length", `${String(saved.days)} days`],
                  ["Marketing team", saved.includesMarketing ? "Included" : "Not included: social posting and the AI team are closed"],
                ]}
              />
            }
          >
            <form className="space-y-4" onSubmit={page.trial.submit} noValidate>
              <FormError error={page.trial.form.formState.errors.root} />
              <TrialFields
                control={page.trial.form.control}
                register={page.trial.form.register}
                errors={page.trial.form.formState.errors}
              />
              <SectionButtons pending={page.trial.pending} onCancel={page.trial.cancel} />
            </form>
          </Section>

          <Section
            title="Limits"
            {...sectionProps("limits")}
            summary={
              <Summary
                rows={LIMIT_KEYS.map((key): [string, ReactNode] => [
                  LIMIT_LABELS[key],
                  limitText(saved.limits[key]),
                ])}
              />
            }
          >
            <form className="space-y-5" onSubmit={page.limits.submit} noValidate>
              <FormError error={page.limits.form.formState.errors.root} />
              <LimitFields
                idPrefix="trial"
                prefix=""
                control={page.limits.form.control as never}
                register={page.limits.form.register as never}
                watch={page.limits.form.watch as never}
                errors={page.limits.form.formState.errors as never}
              />
              <SectionButtons pending={page.limits.pending} onCancel={page.limits.cancel} />
            </form>
          </Section>

          <CardSection page={page} sectionProps={sectionProps("card")} />
        </>
      ) : (
        <SetupForm page={page} />
      )}
    </section>
  );
}

function Numbers({
  running,
  ended,
  refusals,
}: {
  running: number;
  ended: number;
  refusals: Record<string, number[]>;
}) {
  const total = (key: string) => (refusals[key] ?? []).reduce((sum, n) => sum + n, 0);
  const tiles: [string, number][] = [
    ["Trials running", running],
    ["Ended without a plan, 30 days", ended],
    ["Refused at the users limit, 30 days", total("limit_refused_users")],
    ["Refused at the workspaces limit, 30 days", total("limit_refused_workspaces")],
    ["Refused for having no plan, 30 days", total("plan_required_refused")],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map(([label, value]) => (
        <StatCard key={label} label={label} value={value.toLocaleString("en")} />
      ))}
    </div>
  );
}

type Page = ReturnType<typeof useTrialSettings>;

function SetupForm({ page }: { page: Page }) {
  const { form, submit, pending } = page.setup;
  const errors = form.formState.errors;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Set up the trial</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <p className="text-sm text-muted-foreground">
            Not set up yet, so no account gets a trial. The landing card comes next, and stays
            hidden until you show it.
          </p>
          <TrialFields
            control={form.control as never}
            register={form.register as never}
            errors={errors as never}
          />
          <fieldset className="space-y-4">
            <legend className="mb-2 text-sm font-medium">Limits</legend>
            <LimitFields
              idPrefix="trial"
              prefix="limits."
              control={form.control as never}
              register={form.register as never}
              watch={form.watch as never}
              errors={(errors.limits ?? {}) as never}
            />
          </fieldset>
          <Button type="submit" loading={pending}>
            Save
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function TrialFields({
  control,
  register,
  errors,
}: {
  control: Control<{ enabled: boolean; includesMarketing: boolean; days: string }>;
  register: UseFormRegister<{ enabled: boolean; includesMarketing: boolean; days: string }>;
  errors: FieldErrors<{ enabled: boolean; includesMarketing: boolean; days: string }>;
}) {
  return (
    <>
      <Controller
        control={control}
        name="enabled"
        render={({ field }) => (
          <div className="flex items-center gap-3">
            <Switch id="trial-enabled" checked={field.value} onCheckedChange={field.onChange} />
            <Label htmlFor="trial-enabled">New accounts get a free trial</Label>
          </div>
        )}
      />
      <Controller
        control={control}
        name="includesMarketing"
        render={({ field }) => (
          <div className="flex items-center gap-3">
            <Switch id="trial-marketing" checked={field.value} onCheckedChange={field.onChange} />
            <Label htmlFor="trial-marketing">The trial includes the marketing team</Label>
          </div>
        )}
      />
      <Field
        id="trial-days"
        label="Length in days"
        hint={`From 1 to ${String(MAX_DAYS)}.`}
        error={errors.days}
      >
        <Input
          inputMode="numeric"
          dir="ltr"
          className="max-w-40"
          {...fieldAria("trial-days", { error: errors.days, hint: "From 1" })}
          {...register("days")}
        />
      </Field>
    </>
  );
}

function CardSection({
  page,
  sectionProps,
}: {
  page: Page;
  sectionProps: { open: boolean; locked: boolean; onEdit: () => void };
}) {
  const { card, features, saved } = page;
  const errors = card.form.formState.errors;
  const shown = card.form.getValues();
  const summaryCard = saved
    ? (saved.card as unknown as {
        name: { en: string; ar: string };
        description: { en: string; ar: string };
        headline: { en: string; ar: string };
        features: { en: string; ar: string }[];
        cta: { en: string; ar: string };
      })
    : null;
  return (
    <Section
      title="Landing card"
      {...sectionProps}
      summary={
        summaryCard && (
          <Summary
            rows={[
              ["On the landing", saved?.showOnLanding ? "Shown while the trial is on" : "Hidden"],
              [
                "Name",
                <span key="n">
                  {orEmpty(summaryCard.name.en)} · {ar(summaryCard.name.ar)}
                </span>,
              ],
              [
                "Description",
                <span key="d">
                  {orEmpty(summaryCard.description.en)} · {ar(summaryCard.description.ar)}
                </span>,
              ],
              [
                "Headline",
                <span key="h">
                  {orEmpty(summaryCard.headline.en)} · {ar(summaryCard.headline.ar)}
                </span>,
              ],
              [
                "Features",
                summaryCard.features.length ? (
                  <ul key="f" className="space-y-1">
                    {summaryCard.features.map((f, i) => (
                      <li key={i}>
                        {f.en} · {ar(f.ar)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  orEmpty("")
                ),
              ],
              [
                "Button",
                <span key="c">
                  {orEmpty(summaryCard.cta.en)} · {ar(summaryCard.cta.ar)}
                </span>,
              ],
            ]}
          />
        )
      }
    >
      <form className="space-y-5" onSubmit={card.submit} noValidate>
        <FormError error={errors.root} />
        <Controller
          control={card.form.control}
          name="showOnLanding"
          render={({ field }) => (
            <div className="flex items-center gap-3">
              <Switch id="card-show" checked={field.value} onCheckedChange={field.onChange} />
              <Label htmlFor="card-show">Show on the landing while the trial is on</Label>
            </div>
          )}
        />
        <p className="text-sm text-muted-foreground">
          Shown first in the pricing section. Write {"{days}"} in the headline for the trial&apos;s
          length; its limits come from the setting.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {(["name", "description", "headline", "cta"] as const).map((key) => {
            const label = {
              name: "Name",
              description: "Description",
              headline: "Headline",
              cta: "Button",
            }[key];
            return [
              <TextField
                key={`${key}-en`}
                id={`card-${key}-en`}
                label={`${label} in English`}
                error={errors[key]?.en}
                {...card.form.register(`${key}.en`)}
              />,
              <TextField
                key={`${key}-ar`}
                id={`card-${key}-ar`}
                label={`${label} in Arabic`}
                dir="rtl"
                lang="ar"
                error={errors[key]?.ar}
                {...card.form.register(`${key}.ar`)}
              />,
            ];
          })}
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Features</legend>
          {features.rows.length === 0 && (
            <p className="text-sm text-muted-foreground">No features yet.</p>
          )}
          <ul className="space-y-2">
            {features.rows.map((row, index) => {
              const rowErrors = errors.features?.[index];
              if (features.editing === index) {
                return (
                  <li key={row.id} className="space-y-3 rounded-md border border-primary p-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <TextField
                        id={`trial-feature-${String(index)}-en`}
                        label={`Feature ${String(index + 1)} in English`}
                        error={rowErrors?.en}
                        {...card.form.register(`features.${index}.en`)}
                      />
                      <TextField
                        id={`trial-feature-${String(index)}-ar`}
                        label={`Feature ${String(index + 1)} in Arabic`}
                        dir="rtl"
                        lang="ar"
                        error={rowErrors?.ar}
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
              const value = shown.features[index] ?? { en: "", ar: "" };
              return (
                <li
                  key={row.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 ps-3 text-sm ${rowErrors ? "border-error" : ""}`}
                >
                  <span>
                    {orEmpty(value.en)}
                    {value.ar && <> · {ar(value.ar)}</>}
                  </span>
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
                </li>
              );
            })}
          </ul>
          {errors.features && !Array.isArray(errors.features) && (
            <p className="text-[13px] font-semibold text-error">
              {errors.features.root?.message ?? errors.features.message}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={features.editing !== null || features.rows.length >= MAX_FEATURES}
            onClick={features.add}
          >
            <Plus aria-hidden />
            Add a feature
          </Button>
        </fieldset>
        <SectionButtons pending={card.pending} onCancel={card.cancel} />
      </form>
    </Section>
  );
}
