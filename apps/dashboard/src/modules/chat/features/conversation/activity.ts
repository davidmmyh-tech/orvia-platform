import type { useT } from "@/lib/i18n";
import type { ChatRead } from "../../shared/chat.service";

/** One thing the Team chat does before, between or after its words (ai-and-chat.md, Reading and Proposals). */
export type Activity =
  /** `writing`: a reply is being written that this page does not hear. */
  | { step: "pictures" | "brief" | "campaign" | "thinking" | "answering" | "writing" }
  | ({ step: "reading" } & ChatRead)
  /** `kind`: the part of the work being written, as a proposal's item names it. */
  | { step: "preparing"; kind: string | null };

const READERS = ["products", "product", "orders", "sales", "discounts", "campaigns", "tasks", "posts", "store", "putOn"] as const;
/** The readers whose question is a name or a search the person knows, said with it. */
const NAMED = ["product", "products", "campaigns", "orders"] as const;
const KINDS = ["campaign", "product_drafts", "product_work", "video_work", "site_fill", "page"] as const;

/** What it is doing, in words. A reader or a kind the app does not know yet is said in general. */
export function activityText(t: ReturnType<typeof useT>["t"], activity: Activity): string {
  switch (activity.step) {
    case "pictures":
      return t("chat.reading.picture");
    case "brief":
    case "campaign":
      return t(`chat.reading.${activity.step}`);
    case "thinking":
    case "answering":
    case "writing":
      return t(`chat.${activity.step}`);
    case "preparing": {
      const kind = KINDS.find((known) => known === activity.kind);
      return kind ? t(`chat.preparing.${kind}`) : t("chat.preparing");
    }
    case "reading": {
      const named = activity.about ? NAMED.find((known) => known === activity.reader) : undefined;
      if (named) return t(`chat.reading.${named}.named`, { name: activity.about! });
      const reader = READERS.find((known) => known === activity.reader);
      return reader ? t(`chat.reading.${reader}`) : t("chat.reading.other");
    }
  }
}
