import { createContext, useContext, useState } from "react";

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
  /** The card a person was last led to, and why a card that folds its work opens it. A new object each time, so being led to the same one again opens it again. */
  led?: { to: string } | null;
}
const Place = createContext<ReviewPlace>({ hold: () => null, show: null });
export const ReviewPlaceProvider = Place.Provider;
export const useReviewPlace = (): ReviewPlace => useContext(Place);

/** Opens what a card keeps folded each time the person is led to it: `open` is told the id they were led to, when it is one of `ids`. Called while drawing, so the card is never seen folded first. */
export function useLedTo(ids: readonly string[], open: (id: string) => void): void {
  const { led = null } = useReviewPlace();
  const [seen, setSeen] = useState<{ to: string } | null>(null);
  if (led === seen) return;
  setSeen(led);
  if (led && ids.includes(led.to)) open(led.to);
}

/** What holds this work: the work itself, or what it is part of (its campaign). */
export function useReviewHold(...workIds: ReadonlyArray<string | null>): ReviewHold | null {
  const { hold } = useReviewPlace();
  for (const id of workIds) {
    const found = id === null ? null : hold(id);
    if (found) return found;
  }
  return null;
}
