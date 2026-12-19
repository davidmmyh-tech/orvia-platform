import { errorText } from "@/lib/error-text";
import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Table, TableBody, TableLoadingRows } from "@orvistra/ui/ui/table";
import { Textarea } from "@orvistra/ui/ui/textarea";
import type { ReactNode } from "react";
import { type FieldError, get } from "react-hook-form";
import { Section, SectionButtons, Summary } from "../../shared/section";
import { TEXT_SECTIONS, textAt } from "./pricing-text.schema";
import { usePricingText } from "./use-pricing-text";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/**
 * The landing pricing section's own words, around the packages' cards. Staff admins only (the
 * route and the API check). Each section is a locked summary until Edit; Save makes it live.
 */
export function PricingTextPage({ back }: { back: ReactNode }) {
  const { query, text, open, form, edit, submit, pending, cancel } = usePricingText();
  const errors = form.formState.errors;

  const header = (
    <div className="space-y-1">
      {back}
      <h1 className="font-display text-3xl font-semibold">Landing text</h1>
      <p className="text-sm text-muted-foreground">
        The pricing section's words around the packages' cards, in English and Arabic. Each save is
        live on the landing at once.
      </p>
    </div>
  );

  if (query.isError) {
    return (
      <section className="space-y-6">
        {header}
        <Alert variant="destructive">
          <AlertDescription>{errorText(query.error)}</AlertDescription>
        </Alert>
      </section>
    );
  }
  if (!query.data) {
    return (
      <Table aria-busy>
        <TableBody>
          <TableLoadingRows columns={2} />
        </TableBody>
      </Table>
    );
  }

  return (
    <section className="space-y-6">
      {header}
      {text === null ? (
        <Alert>
          <AlertDescription>
            The pricing section has no text yet, so the landing doesn't show it. Run the content
            seed on the server (<code>content:seed</code>) to start from the repo's text, then
            change it here.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {query.data.updatedAt && (
            <p className="text-sm text-muted-foreground">{`Last saved ${dateTime.format(new Date(query.data.updatedAt))}${query.data.updatedBy ? ` by ${query.data.updatedBy}` : ""}`}</p>
          )}
          {TEXT_SECTIONS.map((section) => (
            <Section
              key={section.id}
              title={section.title}
              open={open === section.id}
              locked={open !== null && open !== section.id}
              onEdit={() => edit(section.id)}
              summary={
                <Summary
                  rows={section.fields.map((field): [string, ReactNode] => {
                    const value = textAt(text, field.path);
                    return [
                      field.label,
                      <span key={field.path}>
                        {value.en}
                        {" · "}
                        <bdi dir="rtl" lang="ar">
                          {value.ar}
                        </bdi>
                      </span>,
                    ];
                  })}
                />
              }
            >
              <form className="space-y-4" onSubmit={submit} noValidate>
                <FormError error={errors.root} />
                {section.fields.map((field) => {
                  const id = `text-${field.path.replaceAll(".", "-")}`;
                  return (
                    <fieldset key={field.path} className="space-y-2">
                      <legend className="text-sm font-medium">{field.label}</legend>
                      {field.hint && <p className="text-sm text-muted-foreground">{field.hint}</p>}
                      <div className="grid gap-3 md:grid-cols-2">
                        {(["en", "ar"] as const).map((locale) => {
                          const name = `text.${field.path}.${locale}` as "text.title.en";
                          const error = get(errors, name) as FieldError | undefined;
                          const props = {
                            id: `${id}-${locale}`,
                            ...(locale === "ar" ? { dir: "rtl", lang: "ar" } : {}),
                          };
                          const label = locale === "en" ? "English" : "Arabic";
                          return field.long ? (
                            <Field key={locale} id={props.id} label={label} error={error}>
                              <Textarea
                                {...props}
                                {...fieldAria(props.id, { error })}
                                {...form.register(name)}
                              />
                            </Field>
                          ) : (
                            <TextField
                              key={locale}
                              label={label}
                              error={error}
                              {...props}
                              {...form.register(name)}
                            />
                          );
                        })}
                      </div>
                    </fieldset>
                  );
                })}
                <SectionButtons pending={pending} onCancel={cancel} />
              </form>
            </Section>
          ))}
        </>
      )}
    </section>
  );
}
