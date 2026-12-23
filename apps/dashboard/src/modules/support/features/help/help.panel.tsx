import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { ChatComposer } from "@orvistra/ui/app/chat-composer";
import { Loader } from "@orvistra/ui/app/loader";
import { weekdayName } from "@orvistra/ui/lib/week-hours";
import { cn } from "@orvistra/ui/lib/utils";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@orvistra/ui/ui/popover";
import { ChevronLeft, LifeBuoy } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useStickToBottom } from "@orvistra/ui/lib/use-stick-to-bottom";
import { type MySupport, type SupportLine, supportPictureUrl } from "../../shared/support.service";
import { useHelp } from "./use-help";

/** A line's length. Mirrors the API's `SUPPORT_BOUNDS.line`. */
const LINE_MAX = 2000;

const when = (at: string, locale: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(at));

/**
 * The top bar's Help (support-chat.md): a panel over the page where the user writes to Orvistra's
 * support and reads the answers, live. A dot says support answered. UI only; see useHelp.
 */
export function HelpMenu({ workspaceId }: { workspaceId: string | null }) {
  const { t } = useT();
  const help = useHelp(workspaceId);
  const label = help.unread ? t("support.open.unread") : t("support.open");

  return (
    <Popover open={help.open} onOpenChange={help.setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative" aria-label={label}>
          <LifeBuoy aria-hidden />
          {help.unread && <span aria-hidden className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-primary" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col gap-0 p-0">
        <HelpBody help={help} />
      </PopoverContent>
    </Popover>
  );
}

function HelpBody({ help }: { help: ReturnType<typeof useHelp> }) {
  const { t } = useT();
  const { mine } = help;

  if (mine.isPending)
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader />
      </div>
    );
  if (mine.isError)
    return (
      <div className="p-4">
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {t("support.loadFailed")} {t(errorKeyOf(mine.error))}
            </span>
            <Button variant="outline" size="sm" onClick={() => void mine.refetch()}>
              {t("common.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );

  const data = mine.data;
  return (
    <>
      <div className="space-y-1 border-b p-4">
        <h2 className="text-lg font-semibold">{t("support.title")}</h2>
        <HoursLine data={data} />
      </div>
      {help.viewing ? <Earlier help={help} /> : <Current help={help} data={data} />}
      <div className="border-t p-4">
        {help.canWrite ? (
          <ChatComposer
            id="support-write"
            label={t("support.write.label")}
            maxLength={LINE_MAX}
            pending={help.write.isPending}
            error={help.write.isError ? t("support.write.failed", { reason: t(errorKeyOf(help.write.error)) }) : null}
            onSend={(line) => help.write.mutateAsync(line)}
          />
        ) : (
          <p className="text-muted-foreground">{t("support.write.noWorkspace")}</p>
        )}
      </div>
    </>
  );
}

/** Whether support is here, and when it answers if not: as the API worked it out. */
function HoursLine({ data }: { data: MySupport }) {
  const { t, locale } = useT();
  if (data.open) return <p className="text-[13px] text-muted-foreground">{t("support.hours.open")}</p>;
  const at = data.opensAt;
  return (
    <p className="text-[13px] text-muted-foreground">
      {at ? t("support.hours.away", { day: weekdayName(String(at.weekday) as "0", locale), time: at.from }) : t("support.hours.awayNoTime")}
    </p>
  );
}

function Current({ help, data }: { help: ReturnType<typeof useHelp>; data: MySupport }) {
  const { t, locale } = useT();
  const { scroller, content } = useStickToBottom<HTMLDivElement, HTMLDivElement>();
  return (
    <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto p-4">
      <div ref={content} className="space-y-4">
        {data.current ? <Lines lines={data.current.lines} /> : <p className="text-muted-foreground">{t("support.intro")}</p>}
        {data.earlier.length > 0 && (
          <div className="space-y-1">
            <h3 className="text-[13px] font-semibold text-muted-foreground">{t("support.earlier")}</h3>
            <ul className="divide-y rounded-xl border">
              {data.earlier.map((c) => (
                <li key={c.id}>
                  <button type="button" className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-start hover:bg-subtle" onClick={() => help.view(c.id)}>
                    <span dir="auto" className="line-clamp-1">
                      {c.firstLine || t("support.pictureAlt")}
                    </span>
                    <span className="text-[13px] text-muted-foreground tabular-nums">{when(c.createdAt, locale)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/** A closed conversation, read on its own. */
function Earlier({ help }: { help: ReturnType<typeof useHelp> }) {
  const { t } = useT();
  const { earlier } = help;
  return (
    <div className="relative min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <Button variant="ghost" size="sm" onClick={() => help.view(null)}>
        <ChevronLeft aria-hidden className="rtl:rotate-180" />
        {t("support.earlier.back")}
      </Button>
      {earlier.isPending ? (
        <div className="flex min-h-40 items-center justify-center">
          <Loader />
        </div>
      ) : earlier.isError ? (
        <Alert variant={earlier.error instanceof ApiError && earlier.error.status === 404 ? "default" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{t(errorKeyOf(earlier.error))}</span>
            <Button variant="outline" size="sm" onClick={() => void earlier.refetch()}>
              {t("common.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Lines lines={earlier.data.lines} />
          <p className="text-[13px] text-muted-foreground">{t("support.earlier.closedNote")}</p>
        </>
      )}
    </div>
  );
}

function Lines({ lines }: { lines: SupportLine[] }) {
  const { t, locale } = useT();
  return (
    <ol className="space-y-3">
      {lines.map((line) => {
        const mine = line.author === "user";
        const who = mine ? t("support.author.you") : line.staffName ? t("support.author.staff", { name: line.staffName }) : t("support.author.support");
        return (
          <li key={line.id} className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")}>
            <span className="text-[13px] text-muted-foreground">
              {who} · <span className="tabular-nums">{when(line.createdAt, locale)}</span>
            </span>
            <div className={cn("max-w-[85%] space-y-2 rounded-xl px-3 py-2", mine ? "bg-primary text-primary-foreground" : "bg-subtle")}>
              {line.pictureId && (
                <a href={supportPictureUrl(line.pictureId, false)} target="_blank" rel="noopener noreferrer" aria-label={t("support.openPicture")} className="block">
                  <img src={supportPictureUrl(line.pictureId)} alt={t("support.pictureAlt")} width={240} height={240} className="h-auto max-h-60 w-full rounded-lg object-cover" />
                </a>
              )}
              {line.body && (
                <p dir="auto" className="break-words whitespace-pre-wrap">
                  {line.body}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
