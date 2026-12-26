import { StatCard } from "@orvistra/ui/app/stat-card";
import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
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
import type { ReactNode } from "react";
import { type Control, Controller, type FieldError, useWatch } from "react-hook-form";
import { errorText } from "@/lib/error-text";
import type { AiSettingsState } from "../../shared/ai.service";
import { type AiSettingsValues, cacheShare, example, hasNoDefault, modelLabel, type textModelOptions, usdText } from "./ai-settings.schema";
import { MediaModels } from "./media-models";
import { useAiSettings } from "./use-ai-settings";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const n = (value: number) => value.toLocaleString("en");
const usd = (micro: number | null) => (micro === null ? "Not set" : `$${usdText(micro)}`);
const rate = (micro: number | null) => (micro === null ? "None" : `$${usdText(micro)}`);
/** The select's value for "no model chosen": a select item cannot have an empty value. */
const DEFAULT_MODEL = "default";

/**
 * The AI settings (ai-and-chat.md, Cost and The gate): the model that answers and its published
 * prices, the cost one credit covers, the daily cap and the provider balance, and the numbers to
 * watch. The kill switch is the flag ai_chat. Staff admins only.
 */
export function AiSettingsPage({ actions }: { actions?: ReactNode }) {
  const page = useAiSettings();
  const { state, saved } = page;
  const credit = useWatch({ control: page.form.control, name: "credit" });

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
  const data = state.data;
  const errors = page.form.formState.errors;
  const preview = example(data.rates, credit ?? "");
  const defaultModel = data.provider.defaultModel;
  const mediaOf = (kind: "image" | "model3d" | "video" | "music" | "speech" | "transcript") => data.media.find((item) => item.kind === kind);
  const modelsHint = (otherwise: string) => (page.models.error != null ? `The provider's models could not be read (${errorText(page.models.error)}). The model stays as it is.` : otherwise);

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold">AI</h1>
          {actions}
        </div>
        {saved && (
          <p className="text-sm text-muted-foreground">{`Last saved ${dateTime.format(new Date(saved.updatedAt))}${saved.updatedBy ? ` by ${saved.updatedBy}` : ""}`}</p>
        )}
      </div>
      <Alert>
        <AlertDescription>
          Every AI action uses credits for what it really cost: the provider&apos;s own cost for the
          call. Before a call, the most it may cost is held at the model&apos;s published prices.
          Until what one credit covers and the daily cap are set, AI actions are refused. Changes
          apply to actions from now. Chat is open while the flag ai_chat is on.
        </AlertDescription>
      </Alert>
      <Today data={data} check={page.balanceCheck} />
      <ModelPrices data={data} refresh={page.ratesRefresh} />
      <MediaModels media={data.media} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Model and limits</CardTitle>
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
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="ai-text-model" label="Text model" hint={modelsHint("The model that answers in chat, from the provider's live text models. Its prices are read when you save.")} error={errors.textModel}>
                  <ModelSelect id="ai-text-model" name="textModel" control={page.form.control} options={page.models.options} defaultModel={defaultModel} loading={page.models.loading} error={errors.textModel} />
                </Field>
                {mediaOf("image")?.provider != null && (
                  <Field id="ai-image-model" label="Design model" hint={modelsHint("The model that makes pictures, from the provider's live image models. Its prices are read when you save.")} error={errors.imageModel}>
                    <ModelSelect id="ai-image-model" name="imageModel" control={page.form.control} options={page.models.image} defaultModel={mediaOf("image")?.defaultModel ?? null} loading={page.models.loading} error={errors.imageModel} />
                  </Field>
                )}
                {mediaOf("model3d")?.provider != null && (
                  <Field id="ai-model3d-model" label="3D model" hint={modelsHint("The model that makes 3D models, from the provider's live 3D models. Its prices are read when you save.")} error={errors.model3dModel}>
                    <ModelSelect id="ai-model3d-model" name="model3dModel" control={page.form.control} options={page.models.model3d} defaultModel={mediaOf("model3d")?.defaultModel ?? null} loading={page.models.loading} error={errors.model3dModel} />
                  </Field>
                )}
                {mediaOf("video")?.provider != null && (
                  <Field id="ai-video-model" label="Video model" hint={modelsHint("The model that makes a video's clips, from the provider's live models that start from a picture. Its prices are read when you save.")} error={errors.videoModel}>
                    <ModelSelect id="ai-video-model" name="videoModel" control={page.form.control} options={page.models.video} defaultModel={mediaOf("video")?.defaultModel ?? null} loading={page.models.loading} error={errors.videoModel} />
                  </Field>
                )}
                {mediaOf("music")?.provider != null && (
                  <Field id="ai-music-model" label="Video music model" hint={modelsHint("The model that makes the light instrumental music under a video, from the provider's live audio models. None: videos are made without music, and the dashboard says music is not available. Check the model's terms allow commercial use before choosing it. Its prices are read when you save.")} error={errors.musicModel}>
                    <ModelSelect id="ai-music-model" name="musicModel" control={page.form.control} options={page.models.music} defaultModel={null} none="None: videos have no music" loading={page.models.loading} error={errors.musicModel} />
                  </Field>
                )}
                {mediaOf("speech")?.provider != null && (
                  <Field id="ai-speech-model" label="Video voiceover model" hint={modelsHint("The model that speaks a video's voiceover, from the provider's live audio models. None: a voiceover is not offered. Listen to its Egyptian Arabic voices before choosing it. Its voices and prices are read when you save.")} error={errors.speechModel}>
                    <ModelSelect id="ai-speech-model" name="speechModel" control={page.form.control} options={page.models.speech} defaultModel={null} none="None: no voiceover is offered" loading={page.models.loading} error={errors.speechModel} />
                  </Field>
                )}
                {mediaOf("transcript")?.provider != null && (
                  <Field id="ai-transcript-model" label="Spoken messages model" hint={modelsHint("The model that writes down what a person says in the chat, from the provider's live models made for it. None: the chat shows no microphone. Try it in Egyptian Arabic before choosing it. Its price is read when you save.")} error={errors.transcriptModel}>
                    <ModelSelect id="ai-transcript-model" name="transcriptModel" control={page.form.control} options={page.models.transcript} defaultModel={null} none="None: no microphone in the chat" loading={page.models.loading} error={errors.transcriptModel} />
                  </Field>
                )}
                <TextField
                  id="ai-credit"
                  label="One credit covers (USD)"
                  hint="An action uses its cost divided by this, rounded up."
                  inputMode="decimal"
                  dir="ltr"
                  error={errors.credit}
                  {...page.form.register("credit")}
                />
                <TextField
                  id="ai-cap"
                  label="Daily cap (USD)"
                  hint="The most AI may cost in one day (UTC), all accounts together. New actions are refused once it is reached."
                  inputMode="decimal"
                  dir="ltr"
                  error={errors.cap}
                  {...page.form.register("cap")}
                />
                <TextField
                  id="ai-balance-alert"
                  label="Balance alert below (USD)"
                  hint="Optional: staff are alerted when the provider balance is below this. An empty balance always alerts, and refuses AI actions."
                  inputMode="decimal"
                  dir="ltr"
                  error={errors.balanceAlert}
                  {...page.form.register("balanceAlert")}
                />
              </div>
              {preview && (
                <p className="text-sm text-muted-foreground">
                  {`At the prices of the model in use, a reply reading ${n(preview.inputTokens)} tokens and writing ${n(preview.outputTokens)} costs $${usdText(preview.cost)}, and uses ${n(preview.credits)} credit${preview.credits === 1 ? "" : "s"}.`}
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
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {(
                  [
                    ["Text model", saved.textModel ?? `Default${defaultModel ? ` (${defaultModel})` : ""}`],
                    ...(["image", "model3d", "video", "music", "speech", "transcript"] as const)
                      .filter((kind) => mediaOf(kind)?.provider != null)
                      .map((kind) => {
                        const chosen = { image: saved.imageModel, model3d: saved.model3dModel, video: saved.videoModel, music: saved.musicModel, speech: saved.speechModel, transcript: saved.transcriptModel }[kind];
                        const fallback = mediaOf(kind)?.defaultModel;
                        // Sound and spoken messages have no default: none chosen means none is made.
                        return [{ image: "Design model", model3d: "3D model", video: "Video model", music: "Video music model", speech: "Video voiceover model", transcript: "Spoken messages model" }[kind], chosen ?? (hasNoDefault(kind) ? "None" : `Default${fallback ? ` (${fallback})` : ""}`)] as const;
                      }),
                    ["One credit covers", usd(saved.creditMicroUsd)],
                    ["Daily cap", usd(saved.dailyCapMicroUsd)],
                    ["Balance alert below", usd(saved.balanceAlertMicroUsd)],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-medium break-all">{value}</dd>
                  </div>
                ))}
              </dl>
            )
          )}
        </CardContent>
      </Card>
      <Numbers data={data} />
    </section>
  );
}

/** One model, chosen from the provider's list; the first item is the provider's default. */
function ModelSelect(props: {
  id: string;
  name: "textModel" | "imageModel" | "model3dModel" | "videoModel" | "musicModel" | "speechModel" | "transcriptModel";
  /** What the empty choice is called where it means no model at all (a video's sound). Left out: the provider's default. */
  none?: string;
  control: Control<AiSettingsValues>;
  options: ReturnType<typeof textModelOptions>;
  defaultModel: string | null;
  loading: boolean;
  error: FieldError | undefined;
}) {
  const { options, defaultModel } = props;
  return (
    <Controller
      control={props.control}
      name={props.name}
      render={({ field }) => (
        <Select value={field.value === "" ? DEFAULT_MODEL : field.value} onValueChange={(value) => field.onChange(value === DEFAULT_MODEL ? "" : value)} disabled={props.loading}>
          <SelectTrigger className="w-full" onBlur={field.onBlur} {...fieldAria(props.id, { hint: "set", error: props.error })}>
            <SelectValue placeholder={props.loading ? "Reading the provider's models" : undefined} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT_MODEL}>{props.none ?? `Default${defaultModel ? ` (${options.find((option) => option.model === defaultModel)?.name ?? defaultModel})` : ""}`}</SelectItem>
            {options.map((option) => (
              <SelectItem key={option.model} value={option.model}>
                {option.offered ? modelLabel(option) : `${option.model} (no longer offered)`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}

const CLOSED: Record<NonNullable<AiSettingsState["today"]["closed"]>, string> = {
  cap_unset: "AI actions are refused: the daily cap is not set.",
  cap_reached: "AI actions are refused until tomorrow (UTC): today's cost reached the daily cap. Raise the cap to allow more today.",
  balance_empty: "AI actions are refused: the provider balance is empty. Add funds at the provider, then read the balance again.",
};

type Reader = ReturnType<typeof useAiSettings>["balanceCheck"];

/** What a reading from the provider said when it did not work. */
function ReaderProblem({ reader }: { reader: Reader }) {
  if (reader.running) return null;
  const text = reader.failedWith ? `The provider could not be read (${reader.failedWith}).` : reader.error != null ? errorText(reader.error) : null;
  return text ? (
    <span role="alert" className="text-sm font-semibold text-error">
      {text}
    </span>
  ) : null;
}

/** Today's cost against the cap, and the provider's balance with a way to read it now. */
function Today({ data, check }: { data: AiSettingsState; check: Reader }) {
  const { today, balance } = data;
  return (
    <div className="space-y-3">
      {today.closed && (
        <Alert variant="warning">
          <AlertDescription>{CLOSED[today.closed]}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Cost today (UTC)" value={`$${usdText(today.spentMicroUsd)}`} />
        <StatCard label="Daily cap" value={usd(today.capMicroUsd)} />
        <StatCard label="Provider balance" value={!balance ? "Not watched" : balance.balanceMicroUsd === null ? "Not read yet" : `$${usdText(balance.balanceMicroUsd)}`} />
      </div>
      {balance && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" loading={check.running} onClick={check.run}>
            Read balance now
          </Button>
          <p className="text-sm text-muted-foreground">
            {`${balance.provider}. ${balance.checkedAt ? `Last read ${dateTime.format(new Date(balance.checkedAt))}` : "Never read"}; read every hour.`}
          </p>
          <ReaderProblem reader={check} />
        </div>
      )}
    </div>
  );
}

/** The model that answers and its published prices, read from the provider. */
function ModelPrices({ data, refresh }: { data: AiSettingsState; refresh: Reader }) {
  const { provider, rates } = data;
  if (!provider.name) {
    return (
      <Alert variant="warning">
        <AlertDescription>No AI provider is set on the server (AI_TEXT_PROVIDER), so AI actions are refused.</AlertDescription>
      </Alert>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Model prices</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {`${provider.name}, ${provider.model}. Prices per million tokens, as the provider publishes them. They size the hold before a call; the charge is the provider's own cost.`}
        </p>
        {rates ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-4">
            {(
              [
                ["Input", rate(rates.inputMicroUsdPerMTok)],
                ["Output", rate(rates.outputMicroUsdPerMTok)],
                ["Input read from cache", rate(rates.cachedInputMicroUsdPerMTok)],
                ["Input written to cache", rate(rates.cacheWriteMicroUsdPerMTok)],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <Alert variant="warning">
            <AlertDescription>The prices of this model have not been read yet. AI actions are refused until they are.</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" loading={refresh.running} onClick={refresh.run}>
            Read prices now
          </Button>
          <p className="text-sm text-muted-foreground">
            {rates ? `Last read ${dateTime.format(new Date(rates.fetchedAt))}; last changed ${dateTime.format(new Date(rates.changedAt))}. Read every day.` : "Read every day."}
          </p>
          <ReaderProblem reader={refresh} />
        </div>
      </CardContent>
    </Card>
  );
}

function Numbers({ data }: { data: AiSettingsState }) {
  const sum = (key: "complete" | "stopped" | "failed" | "credits" | "costMicroUsd") =>
    data.usage.reduce((total, row) => total + row[key], 0);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Replies, 30 days" value={n(sum("complete") + sum("stopped"))} />
        <StatCard label="Failed replies, 30 days" value={n(sum("failed"))} />
        <StatCard label="Cost, 30 days" value={`$${usdText(sum("costMicroUsd"))}`} />
      </div>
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
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Model, 30 days</TableHead>
            <TableHead>Charged calls</TableHead>
            <TableHead>Input tokens</TableHead>
            <TableHead>From cache</TableHead>
            <TableHead>Output tokens</TableHead>
            <TableHead>Cost</TableHead>
            <TableHead>Estimated</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.models.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-muted-foreground">
                No charged calls in the last 30 days.
              </TableCell>
            </TableRow>
          )}
          {data.models.map((row) => {
            const share = cacheShare(row.cachedTokens, row.inputTokens);
            return (
              <TableRow key={row.model}>
                <TableRowHeader>{row.model}</TableRowHeader>
                <TableCell>{n(row.calls)}</TableCell>
                <TableCell>{n(row.inputTokens)}</TableCell>
                <TableCell>{share === null ? "None" : `${share}%`}</TableCell>
                <TableCell>{n(row.outputTokens)}</TableCell>
                <TableCell>{`$${usdText(row.costMicroUsd)}`}</TableCell>
                <TableCell>{n(row.estimated)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="text-sm text-muted-foreground">
        From cache: the share of input tokens the provider read from its cache, which costs less.
        Estimated: replies stopped before the provider counted them, charged an estimate.
      </p>
    </div>
  );
}
