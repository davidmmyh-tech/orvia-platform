import type { useT } from "@/lib/i18n";
import type { SiteFill } from "../../shared/site.service";
import { fillErrorKey } from "./fill.schema";

/** What the editor says of a run of the fill action (sites/fill.md), in the page's language. */
type Translate = ReturnType<typeof useT>["t"];

/** What became of the template's films, asked of the Videographer apart: how many wait to be made or looked at, and why one was not asked for. */
export function videosText(run: SiteFill, t: Translate): string[] {
  return [
    ...(run.videos.length > 0 ? [t("site.fill.videos.asked", { count: run.videos.length })] : []),
    ...(run.videoError !== null ? [t("site.fill.videos.none"), t(fillErrorKey(run.videoError))] : []),
  ];
}

/**
 * How a run ended, in one line: what the Web designer wrote (or why it wrote nothing), the
 * pictures the Designer made of those asked for (and why fewer), and the credits it all took.
 */
export function endedText(run: SiteFill, t: Translate): string {
  const parts: string[] = [];
  if (run.status !== "done") parts.push(t("site.fill.failed"), t(fillErrorKey(run.error)));
  else if (run.filled > 0) parts.push(t("site.fill.done", { count: run.filled }));
  // Pictures alone were asked for, or the Web designer's part came to nothing: only that is said.
  else if (run.error !== null) parts.push(t("site.fill.doneNothing"), t(fillErrorKey(run.error)));
  if (run.picturesAsked > 0) {
    parts.push(t("site.fill.pictures.made", { made: run.pictures, asked: run.picturesAsked }));
    if (run.pictureError !== null && run.pictureError !== run.error)
      parts.push(t(fillErrorKey(run.pictureError)));
  }
  parts.push(...videosText(run, t));
  if (run.credits > 0) parts.push(t("site.fill.creditsUsed", { credits: run.credits }));
  return parts.join(" ");
}
