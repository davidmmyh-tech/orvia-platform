import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/lib/i18n";

/**
 * A page of the store's real preview, in a small frame (ai-and-chat.md, Reviewing in the chat): to
 * look at and scroll, as on a phone. It may run its own scripts and nothing more: it cannot move
 * this window. Says when the preview's link does not load, with a way to try again. UI only.
 */
export function StoreFrame({ link, path = "", title, setFrame }: { link: UseQueryResult<string>; /** The page's path under the preview's address; empty: its home page. */ path?: string; title: string; /** Told the frame, where what it shows is sent to it (usePreviewFrame). */ setFrame?: (frame: HTMLIFrameElement | null) => void }) {
  const { t } = useT();
  const [loaded, setLoaded] = useState(false);
  if (link.isError)
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-2 text-[13px]">
        <p>{t("site.review.preview.failed")}</p>
        <Button variant="outline" size="sm" onClick={() => void link.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  return (
    <div className="relative h-80 overflow-hidden rounded-lg border border-border bg-subtle">
      {!loaded && (
        <div className="absolute inset-0 grid place-items-center">
          <Loader label={t("site.editor.preview.loading")} />
        </div>
      )}
      {link.data && (
        <iframe
          ref={setFrame}
          src={`${link.data}${path}`}
          title={title}
          // Only near the screen: a long chat has many cards.
          loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          onLoad={() => setLoaded(true)}
          className={loaded ? "relative size-full border-0 bg-white" : "relative size-full border-0 opacity-0"}
        />
      )}
    </div>
  );
}
