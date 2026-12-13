import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { Field, fieldAria, FormError, TextField } from "@orvia/ui/app/form-field";
import { Button } from "@orvia/ui/ui/button";
import { Checkbox } from "@orvia/ui/ui/checkbox";
import { Label } from "@orvia/ui/ui/label";
import { Textarea } from "@orvia/ui/ui/textarea";
import { Controller, useWatch } from "react-hook-form";
import { FlagClosed } from "@/lib/flag-gate";
import { type MessageKey, useT } from "@/lib/i18n";
import { AuthFooterLink } from "../../shared/auth-links";
import {
  answeredCount,
  MAX_ANSWER_LENGTH,
  type QuestionKey,
  SECTIONS,
} from "./recover-account.schema";
import { useRecoverAccount } from "./use-recover-account";

/** UI only; see useRecoverAccount. */
export function RecoverAccountPage() {
  const { t } = useT();
  const recover = useRecoverAccount();
  const { form, open, sentTo } = recover;
  const values = useWatch({ control: form.control });
  const { errors } = form.formState;

  if (sentTo) {
    return (
      <AuthLayout brandName={t("app.name")} title={t("auth.recover.sentTitle")}>
        <div className="space-y-4">
          <p role="status">{t("auth.recover.sent", { email: sentTo })}</p>
          <AuthFooterLink to="/sign-in">{t("auth.recover.back")}</AuthFooterLink>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      brandName={t("app.name")}
      title={t("auth.recover.title")}
      description={t("auth.recover.intro")}
    >
      <FlagClosed flag="account_recovery">
        <form className="space-y-4" onSubmit={recover.submit} noValidate>
          <FormError error={errors.root} />
          {SECTIONS.map((section) => {
            const title = t(`auth.recover.section.${section.id}` as MessageKey);
            const headingId = `recover-${section.id}-title`;
            const { count, total } = answeredCount(form.getValues(), section.id);
            const hasError =
              "fields" in section
                ? section.fields.some((f) => errors[f])
                : section.questions.some((q) => errors.answers?.[q]);

            if (open !== section.id) {
              return (
                <section
                  key={section.id}
                  aria-labelledby={headingId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border p-4"
                >
                  <div className="min-w-0">
                    <h2 id={headingId} className="font-semibold">
                      {title}
                    </h2>
                    <p
                      className={hasError ? "text-sm text-error" : "text-sm text-muted-foreground"}
                    >
                      {hasError
                        ? t("auth.recover.needsAnswers")
                        : t("auth.recover.answered", { count, total })}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={open !== null}
                    onClick={() => recover.edit(section.id)}
                    aria-describedby={headingId}
                  >
                    {t("auth.recover.edit")}
                  </Button>
                </section>
              );
            }

            return (
              <section
                key={section.id}
                aria-labelledby={headingId}
                className="space-y-4 rounded-2xl border border-primary p-4"
              >
                <h2 id={headingId} className="font-semibold">
                  {title}
                </h2>
                {"fields" in section ? (
                  <>
                    <TextField
                      id="recover-name"
                      label={t("auth.recover.field.name")}
                      error={errors.name}
                      autoComplete="name"
                      {...form.register("name")}
                    />
                    <TextField
                      id="recover-newEmail"
                      label={t("auth.recover.field.newEmail")}
                      hint={t("auth.recover.field.newEmailHint")}
                      error={errors.newEmail}
                      type="email"
                      autoComplete="email"
                      dir="ltr"
                      {...form.register("newEmail")}
                    />
                    <TextField
                      id="recover-oldEmail"
                      label={t("auth.recover.field.oldEmail")}
                      hint={t("auth.recover.field.oldEmailHint")}
                      error={errors.oldEmail}
                      type="email"
                      autoComplete="off"
                      dir="ltr"
                      {...form.register("oldEmail")}
                    />
                  </>
                ) : (
                  section.questions.map((key) => (
                    <Question
                      key={key}
                      questionKey={key}
                      form={form}
                      unknown={values.answers?.[key]?.unknown ?? false}
                    />
                  ))
                )}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={recover.cancel}>
                    {t("auth.recover.cancel")}
                  </Button>
                  <Button type="button" onClick={() => void recover.done()}>
                    {t("auth.recover.done")}
                  </Button>
                </div>
              </section>
            );
          })}
          <Button
            type="submit"
            className="w-full"
            loading={recover.pending}
            disabled={open !== null}
          >
            {recover.pending ? t("auth.recover.submitting") : t("auth.recover.submit")}
          </Button>
          <AuthFooterLink to="/sign-in">{t("auth.recover.back")}</AuthFooterLink>
        </form>
      </FlagClosed>
    </AuthLayout>
  );
}

type QuestionProps = {
  questionKey: QuestionKey;
  form: ReturnType<typeof useRecoverAccount>["form"];
  unknown: boolean;
};

/** One question: free text, or "I don't remember", which clears and locks the text. */
function Question({ questionKey, form, unknown }: QuestionProps) {
  const { t } = useT();
  const id = `recover-q-${questionKey}`;
  const error = form.formState.errors.answers?.[questionKey]?.text;

  return (
    <div className="space-y-2">
      <Field id={id} label={t(`auth.recover.q.${questionKey}` as MessageKey)} error={error}>
        <Textarea
          {...fieldAria(id, { error })}
          rows={2}
          maxLength={MAX_ANSWER_LENGTH}
          disabled={unknown}
          {...form.register(`answers.${questionKey}.text`)}
        />
      </Field>
      <Controller
        control={form.control}
        name={`answers.${questionKey}.unknown`}
        render={({ field }) => (
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-unknown`}
              checked={field.value}
              onCheckedChange={(checked) => {
                field.onChange(checked === true);
                if (checked === true) {
                  form.setValue(`answers.${questionKey}.text`, "");
                  form.clearErrors(`answers.${questionKey}.text`);
                }
              }}
            />
            <Label htmlFor={`${id}-unknown`} className="text-sm font-normal">
              {t("auth.recover.dontRemember")}
            </Label>
          </div>
        )}
      />
    </div>
  );
}
