import { errorText } from "@/lib/error-text";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Table, TableBody, TableLoadingRows } from "@orvistra/ui/ui/table";
import type { ReactNode } from "react";
import { Section, SectionButtons, Summary } from "../../shared/section";
import { MAX_FREE_AI_CREDITS, REFUSAL_KEYS, refusalTotal } from "./free-account.schema";
import { CONFLICT_TEXT, useFreeAccount } from "./use-free-account";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const n = (value: number) => value.toLocaleString("en");
const REFUSAL_LABELS: Record<(typeof REFUSAL_KEYS)[number], string> = {
  limit_refused_users: "Refused at the users limit, 30 days",
  limit_refused_workspaces: "Refused at the workspaces limit, 30 days",
  plan_required_refused: "Refused for having no plan, 30 days",
};

/**
 * The free account (billing/free-account.md): what it is, the AI credits a new account gets once,
 * the free storage (set under Storage), and the numbers to watch. Staff admins only (the route and
 * the API check).
 */
export function FreeAccountPage({
  back,
  storageLink,
}: {
  back: ReactNode;
  /** A link to the Storage settings, labelled by the caller. */
  storageLink: (children: ReactNode) => ReactNode;
}) {
  const page = useFreeAccount();
  const { state, saved } = page;

  if (state.isError) {
    return (
      <div className="space-y-4">
        {back}
        <Alert variant="destructive">
          <AlertDescription>{errorText(state.error)}</AlertDescription>
        </Alert>
        <Button variant="outline" loading={state.isFetching} onClick={() => void state.refetch()}>
          Try again
        </Button>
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
  const errors = page.form.formState.errors;

  return (
    <section className="space-y-6">
      {back}
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Free account</h1>
        {saved && (
          <p className="text-sm text-muted-foreground">{`Last saved ${dateTime.format(new Date(saved.updatedAt))}${saved.updatedBy ? ` by ${saved.updatedBy}` : ""}`}</p>
        )}
      </div>
      <Alert>
        <AlertDescription>
          Every account starts free, with no plan: the owner alone and 1 workspace. It can use
          everything in the dashboard except going live: publishing the store, and connecting and
          posting to social accounts need a paid plan.
        </AlertDescription>
      </Alert>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Free accounts now" value={n(data.freeAccounts)} />
        <StatCard label="Given free credits, 30 days" value={n(data.givenLast30Days)} />
        {REFUSAL_KEYS.map((key) => (
          <StatCard key={key} label={REFUSAL_LABELS[key]} value={n(refusalTotal(data.refusals, key))} />
        ))}
      </div>

      {page.justSaved && (
        <p role="status" className="text-sm text-muted-foreground">
          Saved. Accounts activated from now on get the new amount.
        </p>
      )}

      <Section
        title="Free AI credits"
        open={page.open}
        locked={false}
        onEdit={page.edit}
        summary={
          <Summary
            rows={[
              [
                "AI credits a new account gets",
                saved ? n(saved.aiCredits) : "0 (not set yet, so new accounts get none)",
              ],
            ]}
          />
        }
      >
        <form className="space-y-4" onSubmit={page.submit} noValidate>
          <FormError error={errors.root} />
          {page.conflict && (
            <Alert variant="destructive">
              <AlertDescription>{CONFLICT_TEXT}</AlertDescription>
            </Alert>
          )}
          <Field
            id="free-ai-credits"
            label="AI credits a new account gets"
            hint={`A whole number from 0 to ${n(MAX_FREE_AI_CREDITS)}. 0 gives none.`}
            error={errors.aiCredits}
          >
            <Input
              inputMode="numeric"
              dir="ltr"
              className="max-w-40"
              {...fieldAria("free-ai-credits", { error: errors.aiCredits, hint: "set" })}
              {...page.form.register("aiCredits")}
            />
          </Field>
          <SectionButtons pending={page.pending} onCancel={page.cancel} />
        </form>
      </Section>
      <p className="text-sm text-muted-foreground">
        Given once, when an account is activated, and kept with the credits that never expire: never
        renewed, never expiring. Once per owner email, so a new account with the same email gets none.
        A change applies only to accounts activated afterwards; accounts already activated keep what
        they got.
      </p>

      <p className="text-sm">
        {`Free storage: ${n(data.baseStorageMb)} MB. Every account has it, plan or not. Set under `}
        {storageLink("Storage")}.
      </p>
    </section>
  );
}
