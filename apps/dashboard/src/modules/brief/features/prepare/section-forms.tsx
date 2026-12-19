import { zodResolver } from "@hookform/resolvers/zod";
import { Field, fieldAria, type FormMessage, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Textarea } from "@orvistra/ui/ui/textarea";
import type { ReactNode } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import {
  CAPS,
  CATEGORIES,
  DIALECTS,
  EMOJI,
  GOALS,
  LANGUAGES,
  SEASONS,
  SELLS_VIA,
  TONES,
} from "../../shared/brief-options";
import type { Brief, BriefChannel, BriefDraft } from "../../shared/brief.service";
import { ChoiceGroup, ChoiceSelect, WordList } from "./brief-controls";
import {
  audienceSchema,
  audienceValues,
  businessSchema,
  businessValues,
  channelsSchema,
  channelsValues,
  freeChannels,
  goalsSchema,
  goalsValues,
  rulesSchema,
  rulesValues,
  toBody,
  voiceSchema,
  voiceValues,
  writesArabic,
} from "./brief.schema";
import { useChannelItems, useSectionForm } from "./use-brief";

/**
 * The form of each section, open one at a time from its locked summary. Save sends the section;
 * Cancel leaves it as it was. UI only; see useSectionForm.
 */
type FormProps<S extends keyof Brief & keyof BriefDraft> = {
  workspaceId: string;
  saved: Brief[S];
  /** The shortcut's draft of this section, to check. */
  draft?: BriefDraft[S];
  onSaved: () => void;
  onCancel: () => void;
};

function Frame({
  onSubmit,
  error,
  pending,
  blocked = false,
  onCancel,
  children,
}: {
  onSubmit: () => void;
  error?: FormMessage;
  pending: boolean;
  /** Something inside is still open, so the section cannot be saved yet. */
  blocked?: boolean;
  onCancel: () => void;
  children: ReactNode;
}) {
  const { t } = useT();
  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate>
      {children}
      <FormError error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending} disabled={blocked}>
          {t("brief.save")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("brief.cancel")}
        </Button>
      </div>
    </form>
  );
}

export function BusinessForm({ workspaceId, saved, brandName, draft, onSaved, onCancel }: FormProps<"business"> & { brandName: string }) {
  const { t } = useT();
  const { form, submit, pending } = useSectionForm({
    workspaceId,
    section: "business",
    resolver: zodResolver(businessSchema),
    values: businessValues(saved, brandName, draft),
    toBody: toBody.business,
    onSaved,
  });
  const { errors } = form.formState;
  return (
    <Frame onSubmit={submit} error={errors.root} pending={pending} onCancel={onCancel}>
      <TextField
        id="brief-brand-name"
        label={t("brief.business.name")}
        hint={t("brief.business.name.hint")}
        error={errors.name}
        maxLength={CAPS.brandName}
        {...form.register("name")}
      />
      <TextField
        id="brief-offer"
        label={t("brief.business.offer")}
        hint={t("brief.business.offer.hint")}
        error={errors.offer}
        maxLength={CAPS.offer}
        {...form.register("offer")}
      />
      <Controller
        control={form.control}
        name="category"
        render={({ field }) => (
          <ChoiceSelect
            id="brief-category"
            label={t("brief.business.category")}
            error={errors.category}
            options={CATEGORIES.map((value) => ({ value, label: t(`brief.category.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      <Controller
        control={form.control}
        name="sellsVia"
        render={({ field }) => (
          <ChoiceGroup
            id="brief-sells-via"
            legend={t("brief.business.sellsVia")}
            error={errors.sellsVia as FormMessage | undefined}
            options={SELLS_VIA.map((value) => ({ value, label: t(`brief.sellsVia.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <TextField
        id="brief-customers-in"
        label={t("brief.business.customersIn")}
        hint={t("brief.business.customersIn.hint")}
        error={errors.customersIn}
        maxLength={CAPS.customersIn}
        {...form.register("customersIn")}
      />
      <TextField
        id="brief-send-to"
        dir="auto"
        label={t("brief.business.sendTo")}
        hint={t("brief.business.sendTo.hint")}
        error={errors.sendTo}
        maxLength={CAPS.sendTo}
        {...form.register("sendTo")}
      />
    </Frame>
  );
}

export function AudienceForm({ workspaceId, saved, draft, onSaved, onCancel }: FormProps<"audience">) {
  const { t } = useT();
  const { form, submit, pending } = useSectionForm({
    workspaceId,
    section: "audience",
    resolver: zodResolver(audienceSchema),
    values: audienceValues(saved, draft),
    toBody: toBody.audience,
    onSaved,
  });
  const { errors } = form.formState;
  const language = form.watch("language");
  return (
    <Frame onSubmit={submit} error={errors.root} pending={pending} onCancel={onCancel}>
      <TextField
        id="brief-who"
        label={t("brief.audience.who")}
        hint={t("brief.audience.who.hint")}
        error={errors.who}
        maxLength={CAPS.who}
        {...form.register("who")}
      />
      <Field id="brief-why" label={t("brief.audience.why")} error={errors.why}>
        <Textarea
          {...fieldAria("brief-why", { error: errors.why })}
          rows={3}
          maxLength={CAPS.why}
          {...form.register("why")}
        />
      </Field>
      <Controller
        control={form.control}
        name="language"
        render={({ field }) => (
          <ChoiceSelect
            id="brief-language"
            label={t("brief.audience.language")}
            error={errors.language}
            options={LANGUAGES.map((value) => ({ value, label: t(`brief.language.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      {writesArabic(language) && (
        <Controller
          control={form.control}
          name="dialect"
          render={({ field }) => (
            <ChoiceSelect
              id="brief-dialect"
              label={t("brief.audience.dialect")}
              error={errors.dialect}
              options={DIALECTS.map((value) => ({ value, label: t(`brief.dialect.${value}`) }))}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      )}
    </Frame>
  );
}

export function VoiceForm({ workspaceId, saved, draft, onSaved, onCancel }: FormProps<"voice">) {
  const { t } = useT();
  const { form, submit, pending } = useSectionForm({
    workspaceId,
    section: "voice",
    resolver: zodResolver(voiceSchema),
    values: voiceValues(saved, draft),
    toBody: toBody.voice,
    onSaved,
  });
  const { errors } = form.formState;
  return (
    <Frame onSubmit={submit} error={errors.root} pending={pending} onCancel={onCancel}>
      <Controller
        control={form.control}
        name="tones"
        render={({ field }) => (
          <ChoiceGroup
            id="brief-tones"
            legend={t("brief.voice.tones")}
            hint={t("brief.voice.tones.hint")}
            error={errors.tones as FormMessage | undefined}
            options={TONES.map((value) => ({ value, label: t(`brief.tone.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={form.control}
        name="wordsToUse"
        render={({ field }) => (
          <WordList
            id="brief-words-to-use"
            label={t("brief.voice.wordsToUse")}
            value={field.value}
            onChange={field.onChange}
            max={CAPS.words}
            maxLength={CAPS.word}
          />
        )}
      />
      <Controller
        control={form.control}
        name="wordsToAvoid"
        render={({ field }) => (
          <WordList
            id="brief-words-to-avoid"
            label={t("brief.voice.wordsToAvoid")}
            value={field.value}
            onChange={field.onChange}
            max={CAPS.words}
            maxLength={CAPS.word}
          />
        )}
      />
      <Controller
        control={form.control}
        name="emoji"
        render={({ field }) => (
          <ChoiceSelect
            id="brief-emoji"
            label={t("brief.voice.emoji")}
            error={errors.emoji}
            options={EMOJI.map((value) => ({ value, label: t(`brief.emoji.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      <Field
        id="brief-sample"
        label={t("brief.voice.sample")}
        hint={t("brief.voice.sample.hint")}
        error={errors.sample}
      >
        <Textarea
          {...fieldAria("brief-sample", { hint: t("brief.voice.sample.hint"), error: errors.sample })}
          rows={4}
          maxLength={CAPS.sample}
          {...form.register("sample")}
        />
      </Field>
    </Frame>
  );
}

export function GoalsForm({ workspaceId, saved, draft, onSaved, onCancel }: FormProps<"goals">) {
  const { t } = useT();
  const { form, submit, pending } = useSectionForm({
    workspaceId,
    section: "goals",
    resolver: zodResolver(goalsSchema),
    values: goalsValues(saved, draft),
    toBody: toBody.goals,
    onSaved,
  });
  const { errors } = form.formState;
  return (
    <Frame onSubmit={submit} error={errors.root} pending={pending} onCancel={onCancel}>
      <Controller
        control={form.control}
        name="mainGoal"
        render={({ field }) => (
          <ChoiceSelect
            id="brief-main-goal"
            label={t("brief.goals.mainGoal")}
            error={errors.mainGoal}
            options={GOALS.map((value) => ({ value, label: t(`brief.goal.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      <Controller
        control={form.control}
        name="seasons"
        render={({ field }) => (
          <ChoiceGroup
            id="brief-seasons"
            legend={t("brief.goals.seasons")}
            options={SEASONS.map((value) => ({ value, label: t(`brief.season.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <TextField
        id="brief-own-dates"
        label={t("brief.goals.ownDates")}
        hint={t("brief.goals.ownDates.hint")}
        error={errors.ownDates}
        maxLength={CAPS.ownDates}
        {...form.register("ownDates")}
      />
    </Frame>
  );
}

export function ChannelsForm({
  workspaceId,
  saved,
  onSaved,
  onCancel,
}: {
  workspaceId: string;
  saved: Brief["channels"];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = useSectionForm({
    workspaceId,
    section: "channels",
    resolver: zodResolver(channelsSchema),
    values: channelsValues(saved),
    toBody: toBody.channels,
    onSaved,
  });
  const items = form.watch("items");
  const rows = useChannelItems(items, (next) => form.setValue("items", next, { shouldDirty: true }));
  const labelOf = (channel: string) => t(`brief.channel.${channel as BriefChannel}`);
  const nameOf = (channel: string, handle: string) => `${labelOf(channel)} ${handle}`;

  const editor = (
    <div className="space-y-3 rounded-lg border border-border p-4">
      <ChoiceSelect
        id="brief-channel"
        label={t("brief.channels.channel")}
        error={rows.errors.channel}
        options={freeChannels(
          items,
          typeof rows.editing === "number" ? items[rows.editing]?.channel : undefined,
        ).map((value) => ({ value, label: t(`brief.channel.${value}`) }))}
        value={rows.item.channel}
        onChange={(channel) => rows.setItem({ channel })}
      />
      <Field id="brief-handle" label={t("brief.channels.handle")} error={rows.errors.handle}>
        <Input
          {...fieldAria("brief-handle", { error: rows.errors.handle })}
          dir="auto"
          maxLength={CAPS.handle}
          value={rows.item.handle}
          onChange={(event) => rows.setItem({ handle: event.target.value })}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Enter finishes this channel; it must not save the section.
            event.preventDefault();
            rows.done();
          }}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={rows.done}>
          {t("brief.channels.done")}
        </Button>
        <Button type="button" variant="outline" onClick={rows.cancel}>
          {t("brief.cancel")}
        </Button>
      </div>
    </div>
  );

  return (
    <Frame
      onSubmit={submit}
      error={form.formState.errors.root}
      pending={pending}
      blocked={rows.editing !== null}
      onCancel={onCancel}
    >
      <p className="text-muted-foreground">{t("brief.channels.intro")}</p>
      {items.length === 0 && rows.editing === null && (
        <p className="text-muted-foreground">{t("brief.channels.none")}</p>
      )}
      <ul className="space-y-2">
        {items.map((item, index) =>
          rows.editing === index ? (
            <li key={index}>{editor}</li>
          ) : (
            <li
              key={index}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-4 py-2"
            >
              <span className="flex min-w-0 flex-wrap gap-x-3 text-[15px]">
                <span className="text-muted-foreground">{labelOf(item.channel)}</span>
                <span className="break-all" dir="auto">
                  {item.handle}
                </span>
              </span>
              <span className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={rows.editing !== null}
                  aria-label={t("brief.channels.edit.label", { name: nameOf(item.channel, item.handle) })}
                  onClick={() => rows.open(index)}
                >
                  {t("brief.edit")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={rows.editing !== null}
                  aria-label={t("brief.channels.remove.label", { name: nameOf(item.channel, item.handle) })}
                  onClick={() => rows.remove(index)}
                >
                  {t("brief.products.remove")}
                </Button>
              </span>
            </li>
          ),
        )}
      </ul>
      {rows.editing === "new" && editor}
      {rows.editing === null && items.length < CAPS.channels && (
        <Button type="button" variant="outline" onClick={() => rows.open("new")}>
          {t("brief.channels.add")}
        </Button>
      )}
    </Frame>
  );
}

export function RulesForm({ workspaceId, saved, draft, onSaved, onCancel }: FormProps<"rules">) {
  const { t } = useT();
  const { form, submit, pending } = useSectionForm({
    workspaceId,
    section: "rules",
    resolver: zodResolver(rulesSchema),
    values: rulesValues(saved, draft),
    toBody: toBody.rules,
    onSaved,
  });
  const { errors } = form.formState;
  return (
    <Frame onSubmit={submit} error={errors.root} pending={pending} onCancel={onCancel}>
      <Controller
        control={form.control}
        name="neverSay"
        render={({ field }) => (
          <WordList
            id="brief-never-say"
            label={t("brief.rules.neverSay")}
            hint={t("brief.rules.neverSay.hint")}
            value={field.value}
            onChange={field.onChange}
            max={CAPS.neverSayItems}
            maxLength={CAPS.neverSay}
          />
        )}
      />
      <TextField
        id="brief-competitors"
        label={t("brief.rules.competitors")}
        error={errors.competitors}
        maxLength={CAPS.competitors}
        {...form.register("competitors")}
      />
      <Field id="brief-difference" label={t("brief.rules.difference")} error={errors.difference}>
        <Textarea
          {...fieldAria("brief-difference", { error: errors.difference })}
          rows={3}
          maxLength={CAPS.difference}
          {...form.register("difference")}
        />
      </Field>
    </Frame>
  );
}
