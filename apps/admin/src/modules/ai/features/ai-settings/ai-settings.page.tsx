import { StatCard } from "@orvia/ui/app/stat-card";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvia/ui/ui/card";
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
import { useWatch } from "react-hook-form";
import { errorText } from "@/lib/error-text";
import type { AiSettingsState } from "../../shared/ai.service";
import { example, usdText } from "./ai-settings.schema";
import { useAiSettings } from "./use-ai-settings";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const n = (value: number) => value.toLocaleString("en");
const usd = (micro: number | null) => (micro === null ? "Not set" : `$${usdText(micro)}`);

/**
 * The AI settings (ai-and-chat.md, Cost): what tokens cost, the cost one credit covers, the
 * provider in use, and the numbers to watch. The kill switch is the flag ai_chat. Staff admins only.
 */
export function AiSettingsPage() {
  const page = useAiSettings();
  const { state, saved } = page;
  const values = useWatch({ control: page.form.control });

  if (state.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(state.error)}</AlertDescription>
      </Alert>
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
  const errors = page.form.formState.errors;
  const preview = example({
    input: values.input ?? "",
    output: values.output ?? "",
    credit: values.credit ?? "",
  });

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">AI</h1>
        {saved && (
          <p className="text-sm text-muted-foreground">{`Last saved ${dateTime.format(new Date(saved.updatedAt))}${saved.updatedBy ? ` by ${saved.updatedBy}` : ""}`}</p>
        )}
      </div>
      <Alert>
        <AlertDescription>
          Every AI action uses credits for what it really cost: the provider&apos;s own cost when it
          gives one, otherwise its tokens at these prices. Until all three are set, AI actions are
          refused. Changes apply to actions from now. Chat is open while the flag ai_chat is on.
        </AlertDescription>
      </Alert>
      <Numbers data={state.data} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Prices</CardTitle>
          {!page.editing && (
            <Button variant="outline" size="sm" onClick={page.edit}>
              Change
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {page.editing ? (
            <form className="space-y-5" onSubmit={page.submit} noValidate>
              <FormError error={errors.root} />
              {!saved && (
                <p className="text-sm text-muted-foreground">
                  Not set up yet, so AI actions are refused.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <TextField
                  id="ai-input"
                  label="A million tokens in (USD)"
                  hint="What the model charges for what it reads."
                  inputMode="decimal"
                  dir="ltr"
                  error={errors.input}
                  {...page.form.register("input")}
                />
                <TextField
                  id="ai-output"
                  label="A million tokens out (USD)"
                  hint="What the model charges for what it writes."
                  inputMode="decimal"
                  dir="ltr"
                  error={errors.output}
                  {...page.form.register("output")}
                />
                <TextField
                  id="ai-credit"
                  label="One credit covers (USD)"
                  hint="An action uses its cost divided by this, rounded up."
                  inputMode="decimal"
                  dir="ltr"
                  error={errors.credit}
                  {...page.form.register("credit")}
                />
              </div>
              {preview && (
                <p className="text-sm text-muted-foreground">
                  {`A reply reading ${n(preview.inputTokens)} tokens and writing ${n(preview.outputTokens)} costs $${usdText(preview.cost)}, and uses ${n(preview.credits)} credit${preview.credits === 1 ? "" : "s"}.`}
                </p>
              )}
              <div className="flex gap-2">
                <Button type="submit" loading={page.pending}>
                  Save
                </Button>
                {saved && (
                  <Button type="button" variant="outline" onClick={page.cancel}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          ) : (
            saved && (
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                {(
                  [
                    ["A million tokens in", usd(saved.inputMicroUsdPerMTok)],
                    ["A million tokens out", usd(saved.outputMicroUsdPerMTok)],
                    ["One credit covers", usd(saved.creditMicroUsd)],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            )
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function Numbers({ data }: { data: AiSettingsState }) {
  const sum = (key: "complete" | "stopped" | "failed" | "credits" | "costMicroUsd") =>
    data.usage.reduce((total, row) => total + row[key], 0);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Provider in use" value={data.provider.name ?? "None"} />
        <StatCard label="Replies, 30 days" value={n(sum("complete") + sum("stopped"))} />
        <StatCard label="Failed replies, 30 days" value={n(sum("failed"))} />
        <StatCard label="Cost, 30 days" value={`$${usdText(sum("costMicroUsd"))}`} />
      </div>
      {data.provider.model && (
        <p className="text-sm text-muted-foreground">{`Model: ${data.provider.model}. The provider is set on the server (AI_TEXT_PROVIDER).`}</p>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Provider, 30 days</TableHead>
            <TableHead>Replies</TableHead>
            <TableHead>Stopped</TableHead>
            <TableHead>Failed</TableHead>
            <TableHead>Credits</TableHead>
            <TableHead>Cost</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.usage.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-muted-foreground">
                No replies in the last 30 days.
              </TableCell>
            </TableRow>
          )}
          {data.usage.map((row) => (
            <TableRow key={row.provider}>
              <TableRowHeader>{row.provider}</TableRowHeader>
              <TableCell>{n(row.complete)}</TableCell>
              <TableCell>{n(row.stopped)}</TableCell>
              <TableCell>{n(row.failed)}</TableCell>
              <TableCell>{n(row.credits)}</TableCell>
              <TableCell>{`$${usdText(row.costMicroUsd)}`}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
