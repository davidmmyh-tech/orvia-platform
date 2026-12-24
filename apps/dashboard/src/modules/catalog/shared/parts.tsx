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
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-x-3 gap-y-2">
          {/* In a narrow card the action goes under the words instead of squeezing them into a thin column. */}
          <div className="min-w-48 flex-1 space-y-1">
            <CardTitle>
              <h2 id={`${id}-title`} className="text-base font-semibold">
                {title}
              </h2>
            </CardTitle>
            {/* What the part is for, said quietly under its name: the content below starts at once. */}
            {intro && <p className="max-w-prose text-sm text-muted-foreground">{intro}</p>}
          </div>
          {action}
        </CardHeader>
        <CardContent className="space-y-3">
          {children}
        </CardContent>
      </Card>
    </section>
  );
}

/**
 * Why a change was refused, as the last line of its card or dialog. It takes no room while there
 * is nothing to say (decided 2026-12-23: an empty line kept under every card of the product page
 * read as a gap), and being last, it pushes nothing the person is acting on.
 */
export function ChangeError({ error }: { error: unknown }) {
  const { t } = useT();
  if (!error) return null;
  return (
    <p role="alert" className="text-[13px] font-semibold text-error">
      {t(problemKey(error))}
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
