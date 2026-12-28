import { createContext, useContext } from "react";

/** Why a draft is not answered now. `answering`: something was written after it and is being answered, so it may still change. `changing`: a newer card, `by` its id, would take its place and waits for the person. */
export type ReviewHold = { why: "answering" } | { why: "changing"; by: string };

/**
 * What a review card is told by the place it is drawn in, beside the work itself (ai-and-chat.md,
 * When a card is outdated): in a chat, what was said after a draft may change it. Anywhere else
 * nothing holds a draft, and there is no other card to go to.
 */
export interface ReviewPlace {
  /** What holds a piece of work here; null: nothing does. */
  hold: (workId: string) => ReviewHold | null;
  /** Brings another card of this place into view, by its id. Null where none can be. */
  show: ((cardId: string) => void) | null;
}
const Place = createContext<ReviewPlace>({ hold: () => null, show: null });
export const ReviewPlaceProvider = Place.Provider;
export const useReviewPlace = (): ReviewPlace => useContext(Place);

/** What holds this work: the work itself, or what it is part of (its campaign). */
export function useReviewHold(...workIds: ReadonlyArray<string | null>): ReviewHold | null {
  const { hold } = useReviewPlace();
  for (const id of workIds) {
    const found = id === null ? null : hold(id);
    if (found) return found;
  }
  return null;
}
