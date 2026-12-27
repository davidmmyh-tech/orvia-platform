import { Loader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { type FieldGroup, LANGUAGES, type Language } from "@orvistra/templates";
import { ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { type Control, Controller, useWatch } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { StoreSite } from "../../shared/site.service";
import { LANGUAGE_NAME, type Template } from "../../shared/template";
import {
  fieldsOf,
  partsOf,
  problemCount,
  problemsIn,
  type Settings,
  untranslatedCount,
  warningsIn,
} from "./editor.schema";
import { ListInput } from "./list-input";
import { MenuInput } from "./menu-input";
import { type InputContext, SettingInput } from "./setting-input";

const PART_NAME = {
  home: "site.editor.part.home",
  site: "site.editor.part.site",
  pages: "site.editor.part.pages",
} as const;

/**
 * The settings beside the preview (sites/editor.md, "The screen"): first the list of the
 * template's groups, then one group alone with the way back to the list. Under them, always in
 * the same place, the ask to the Web designer. UI only.
 */
export function SettingsPanel({
  id,
  hidden,
  site,
  template,
  control,
  context,
  onLanguage,
  openGroup,
  onOpenGroup,
  running,
  proposal,
  draft,
  mayDraft,
  onDraftGroup,
}: {
  id: string;
  hidden: boolean;
  site: StoreSite;
  template: Template;
  control: Control<Settings>;
  context: InputContext;
  onLanguage: (language: Language) => void;
  /** The key of the group shown, or null for the list. */
  openGroup: string | null;
  onOpenGroup: (key: string | null) => void;
  /** A run is writing the site: nothing is typed under it. */
  running: boolean;
  /** A proposal waits: it is answered here, and the settings take nothing until it is. */
  proposal: ReactNode;
  /** Asking for the whole site; null when the template has nothing the team could make. */
  draft: { label: string; onAsk: () => void } | null;
  mayDraft: boolean;
  /** Asking for one group again; null when it has nothing the team could make. */
  onDraftGroup: (group: FieldGroup) => (() => void) | null;
}) {
  const { t, locale } = useT();
  const fieldId = useId();
  const values = useWatch({ control }) as Settings;
  const problems = problemsIn(template, values);
  const warnings = warningsIn(template, values, site.facts, problems);
  const { languages } = site.facts;
  const locked = running || Boolean(proposal);
  const group = proposal ? undefined : template.groups.find((item) => item.key === openGroup);

  // The keyboard follows: into the group that was opened here, and back to its row in the list.
  const box = useRef<HTMLDivElement>(null);
  const focusOn = useRef<string | null>(null);
  useEffect(() => {
    if (focusOn.current === null) return;
    box.current?.querySelector<HTMLElement>(`[data-focus="${focusOn.current}"]`)?.focus();
    focusOn.current = null;
  }, [openGroup]);
  const go = (key: string | null) => {
    focusOn.current = key === null ? `row:${openGroup ?? ""}` : "back";
    onOpenGroup(key);
  };

  /** What a group still needs, the same on its row and on its own view. */
  const stateOf = (item: FieldGroup) => {
    const toFix = problemCount(template, item, problems);
    if (toFix > 0)
      return <Badge variant="bad">{t("site.editor.problems", { count: toFix })}</Badge>;
    const toTranslate = untranslatedCount(
      template,
      item,
      values,
      context.language,
      context.defaultLanguage,
    );
    return (
      toTranslate > 0 && (
        <Badge variant="warn">{t("site.editor.toTranslate", { count: toTranslate })}</Badge>
      )
    );
  };
  const draftGroup = group && onDraftGroup(group);

  return (
    <div
      id={id}
      ref={box}
      hidden={hidden}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-card lg:w-96 lg:flex-none lg:border-e lg:border-border"
    >
      {languages.length > 1 && (
        <Tabs
          value={context.language}
          onValueChange={(value) => onLanguage(value as Language)}
          className="px-5 pt-1"
        >
          <TabsList aria-label={t("site.editor.language")}>
            {LANGUAGES.filter((language) => languages.includes(language)).map((language) => (
              <TabsTrigger key={language} value={language}>
                {t(LANGUAGE_NAME[language])}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      {/* Over the settings, so nothing moves when a run starts. */}
      {running && (
        <div className="absolute inset-x-5 top-20 z-10 flex justify-center">
          <div className="rounded-xl border border-border bg-card px-5 py-4 shadow-sm">
            <Loader label={t("site.fill.running")} />
          </div>
        </div>
      )}
      <form
        aria-label={t("site.editor.groups")}
        noValidate
        onSubmit={(event) => event.preventDefault()}
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* A box of its own per view, so each starts at its top. `relative`: labels for screen readers stay within its scrolling. */}
        <div
          key={group?.key ?? ""}
          className="relative min-h-0 flex-1 animate-in overflow-y-auto px-5 py-5 duration-200 fade-in-0 motion-reduce:animate-none"
        >
          {proposal && (
            <div className="mb-6 space-y-4">
              {proposal}
              <p className="text-[13px] text-muted-foreground">{t("site.proposal.locked")}</p>
            </div>
          )}
          <div inert={locked} className={locked ? "opacity-40" : undefined}>
            {group ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="-ms-2.5"
                  data-focus="back"
                  onClick={() => go(null)}
                >
                  <ChevronLeft aria-hidden className="rtl:rotate-180" />
                  {t("site.editor.all")}
                </Button>
                <div className="mt-3 mb-6 flex min-h-7 items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-semibold">{group.label[locale]}</h2>
                  {stateOf(group)}
                </div>
                <div className="space-y-6">
                  {fieldsOf(template, group).map((field) => (
                    <Controller
                      key={field.path}
                      control={control}
                      name={field.path}
                      render={({ field: bound, fieldState }) =>
                        field.kind === "list" ? (
                          <ListInput
                            template={template}
                            field={field}
                            value={bound.value}
                            onChange={bound.onChange}
                            error={fieldState.error}
                            context={context}
                          />
                        ) : field.kind === "menu" ? (
                          <MenuInput
                            field={field}
                            value={bound.value}
                            onChange={bound.onChange}
                            context={context}
                          />
                        ) : (
                          <SettingInput
                            id={`${fieldId}-${field.path}`}
                            field={field}
                            value={bound.value}
                            onChange={bound.onChange}
                            error={fieldState.error}
                            warning={warnings[field.path] ? t(warnings[field.path]!) : undefined}
                            context={context}
                          />
                        )
                      }
                    />
                  ))}
                </div>
                {draftGroup && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="-ms-2.5 mt-6"
                    disabled={!mayDraft}
                    onClick={draftGroup}
                  >
                    <PenLine aria-hidden />
                    {t("site.fill.openGroup")}
                  </Button>
                )}
              </>
            ) : (
              <div className="space-y-7">
                <p className="text-sm text-muted-foreground">{t("site.editor.saving")}</p>
                {partsOf(template).map((part) => (
                  <section key={part.key} aria-labelledby={`${fieldId}-${part.key}`}>
                    <h2
                      id={`${fieldId}-${part.key}`}
                      className="mb-1 font-sans text-[13px] font-semibold text-muted-foreground"
                    >
                      {t(PART_NAME[part.key])}
                    </h2>
                    <ul className="-mx-3">
                      {part.groups.map((item) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            data-focus={`row:${item.key}`}
                            onClick={() => go(item.key)}
                            className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-start text-[15px] font-medium outline-none hover:bg-subtle focus-visible:ring-4 focus-visible:ring-focus"
                          >
                            <GroupName label={item.label[locale]} underPage={part.key === "home"} />
                            {stateOf(item)}
                            <ChevronRight
                              aria-hidden
                              className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      </form>
      {draft && (
        <div className="border-t border-border px-5 py-4">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={!mayDraft}
            onClick={draft.onAsk}
          >
            <PenLine aria-hidden />
            {draft.label}
          </Button>
        </div>
      )}
    </div>
  );
}

/** A group's name on its row. Under its page's heading, "Home: opening" reads "Opening"; a screen reader still hears it whole. */
function GroupName({ label, underPage }: { label: string; underPage: boolean }) {
  const at = underPage ? label.indexOf(": ") : -1;
  if (at < 0) return <span className="min-w-0 flex-1">{label}</span>;
  return (
    <span className="min-w-0 flex-1">
      <span className="sr-only">{label.slice(0, at + 1)}</span>{" "}
      <span className="inline-block first-letter:uppercase">{label.slice(at + 2)}</span>
    </span>
  );
}
