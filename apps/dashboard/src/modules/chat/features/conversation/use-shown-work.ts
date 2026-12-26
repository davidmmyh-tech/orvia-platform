import { type RefObject, useEffect, useRef } from "react";

/** How long the card a link leads to is waited for, while the chat and the card load. */
const WAIT_MS = 15_000;

/** Scrolls `box`, and only it, to the card of `work` once it is drawn, and gives it the focus; `onEnd` then, or when it did not come. Returns the way to stop looking. */
function lookFor(box: HTMLElement, work: string, onEnd: () => void): () => void {
  const show = () => {
    const card = [...box.querySelectorAll<HTMLElement>("[data-review]")].find((each) => each.dataset.review === work);
    if (!card) return;
    box.scrollTop += card.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
    card.focus({ preventScroll: true });
    end();
  };
  const observer = new MutationObserver(show);
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
  };
  const end = () => {
    stop();
    onEnd();
  };
  const timer = setTimeout(end, WAIT_MS);
  observer.observe(box, { childList: true, subtree: true });
  show();
  return stop;
}

/**
 * Brings a piece of work's card into view and gives it the focus, once (ai-and-chat.md, Reviewing
 * in the chat): a "ready" notice leads to `?work=<id>`. The card may still be loading, so it is
 * looked for as the chat draws, for a while. `onShown` clears it from the address, so the same
 * card can be led to again.
 */
export function useShownWork(work: string | null, scroller: RefObject<HTMLElement | null>, onShown?: () => void) {
  const shown = useRef(onShown);
  useEffect(() => {
    shown.current = onShown;
  });
  useEffect(() => {
    const box = scroller.current;
    return work && box ? lookFor(box, work, () => shown.current?.()) : undefined;
  }, [work, scroller]);
}
