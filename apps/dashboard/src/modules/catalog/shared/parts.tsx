import { type FormMessage, useFormMessage } from "@orvistra/ui/app/form-field";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { problemKey } from "./problems";

/** One part of the product page: a titled card, with its action at the end of the title's row. UI only. */
export function Part({ id, title, intro, action, children }: { id: string; title: string; intro?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`}>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>
            <h2 id={`${id}-title`} className="text-lg font-semibold">
              {title}
            </h2>
          </CardTitle>
          {action}
        </CardHeader>
        <CardContent className="space-y-4">
          {intro && <p className="max-w-prose text-muted-foreground">{intro}</p>}
          {children}
        </CardContent>
      </Card>
    </section>
  );
}

/** Why a change was refused, in a line kept for it: it takes its room whether or not there is something to say, so nothing moves when it appears. */
export function ChangeError({ error }: { error: unknown }) {
  const { t } = useT();
  return (
    <p role={error ? "alert" : undefined} className="min-h-5 text-[13px] font-semibold text-error">
      {error ? t(problemKey(error)) : ""}
    </p>
  );
}

/** A form message that is not under one input (a text needed in one language at least). */
export function GroupError({ error }: { error?: FormMessage }) {
  const text = useFormMessage(error);
  return text ? (
    <p role="alert" className="text-[13px] font-semibold text-error">
      {text}
    </p>
  ) : null;
}

/** A term and its value on one row of a read-only summary. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-end font-medium">{children}</dd>
    </div>
  );
}
