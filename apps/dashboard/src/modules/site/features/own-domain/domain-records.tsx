import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Copy } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { DomainRecord } from "../../shared/own-domain.service";
import { useCopyValue } from "./use-own-domain";

/** The records to add at the domain company, each with what the last look found. UI only. */
export function DomainRecords({ records }: { records: DomainRecord[] }) {
  const { t } = useT();
  return (
    <ol className="space-y-3">
      {records.map((record) => (
        <li key={record.purpose} className="space-y-3 rounded-lg border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{t(`domain.record.${record.purpose}`)}</h3>
            <Badge variant={record.found ? "ok" : "off"}>
              {t(record.found ? "domain.record.found" : "domain.record.notFound")}
            </Badge>
          </div>
          <dl className="space-y-2 text-sm">
            <Line label={t("domain.record.type")} value={record.type} />
            <Line
              label={t("domain.record.name")}
              value={record.host}
              copyLabel={t("domain.copyName", { type: record.type })}
            />
            <Line
              label={t("domain.record.value")}
              value={record.value}
              copyLabel={t("domain.copyValue", { type: record.type })}
            />
          </dl>
        </li>
      ))}
    </ol>
  );
}

const COPY_WORDS = ["idle", "copied", "failed"] as const;

/** One part of a record. With `copyLabel`, a button that copies it: it is pasted into another site, letter for letter. */
function Line({ label, value, copyLabel }: { label: string; value: string; copyLabel?: string }) {
  const { t } = useT();
  const { state, copy } = useCopyValue(value);
  return (
    <div className="grid min-h-9 grid-cols-[4rem_1fr_auto] items-center gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">
        <bdi dir="ltr" className="font-mono break-all">
          {value}
        </bdi>
        {state !== "idle" && (
          <span role="status" className="sr-only">
            {t(state === "copied" ? "domain.copied" : "domain.copyFailed")}
          </span>
        )}
      </dd>
      {copyLabel && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={copyLabel}
          onClick={() => void copy()}
        >
          <Copy aria-hidden />
          <span className="grid">
            {/* Every word in one place: the button keeps its width. */}
            {COPY_WORDS.map((word) => (
              <span
                key={word}
                className={`col-start-1 row-start-1 ${word === state ? "" : "invisible"}`}
              >
                {t(`domain.copy.${word}`)}
              </span>
            ))}
          </span>
        </Button>
      )}
    </div>
  );
}
