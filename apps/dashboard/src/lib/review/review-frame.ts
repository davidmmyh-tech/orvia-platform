import { createContext, useContext } from "react";

/**
 * How much of itself a review card draws where it is put (ai-and-chat.md, Reviewing in the chat).
 * A card on its own says whose work it is, what and where it stands, in a frame. Opened from a row
 * that already says those, it draws only what is new, so nothing is said twice or boxed in a box.
 * `alone`: everything. `unframed`: everything, with no box of its own. `in_row`: only what is
 * inside, and where it stands once that is no longer waiting. `in_live_row`: only what is inside,
 * its row's badge following the work by itself.
 */
export type ReviewFrame = "alone" | "unframed" | "in_row" | "in_live_row";
const Frame = createContext<ReviewFrame>("alone");
export const ReviewFrameProvider = Frame.Provider;
export const useReviewFrame = (): ReviewFrame => useContext(Frame);
/** Whether the row a card is opened from already says its name. */
export const isInRow = (frame: ReviewFrame): boolean => frame === "in_row" || frame === "in_live_row";
