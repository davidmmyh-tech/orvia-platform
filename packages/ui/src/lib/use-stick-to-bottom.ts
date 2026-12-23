import { useCallback, useEffect, useRef } from "react";

/** How close to the end still counts as reading the newest message. */
const NEAR_END_PX = 80;

/**
 * Keeps a conversation's newest writing in view (the campaign chat, talking to a role). Put
 * `scroller` on the box that scrolls and `content` on what is inside it: whenever the content
 * grows (a message, the next words of an answer, a picture that loaded) the box is scrolled to
 * its end, unless the person has scrolled up to read. Only the box itself is scrolled, never the
 * page around it. `follow` goes back to the end, for when the person sends something.
 */
export function useStickToBottom<Scroller extends HTMLElement = HTMLDivElement, Content extends HTMLElement = HTMLDivElement>() {
  const scroller = useRef<Scroller>(null);
  const content = useRef<Content>(null);
  const atEnd = useRef(true);
  /** Where the box was last scrolled to from here. */
  const putAt = useRef(0);

  useEffect(() => {
    const box = scroller.current;
    const inside = content.current;
    if (!box || !inside) return;
    const toEnd = () => {
      if (!atEnd.current) return;
      box.scrollTop = box.scrollHeight;
      putAt.current = box.scrollTop;
    };
    const onScroll = () => {
      if (box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END_PX) atEnd.current = true;
      // Away from the end only when the person moved up from where the box was put. A scroll event
      // arrives a moment after the scroll it reports: by then a long answer may have grown the
      // content past the margin, and that is not the person leaving.
      else if (box.scrollTop < putAt.current - 1) atEnd.current = false;
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    // Not in every test environment; the first scroll below still happens.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(toEnd);
    observer?.observe(inside);
    observer?.observe(box);
    toEnd();
    return () => {
      box.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, []);

  const follow = useCallback(() => {
    atEnd.current = true;
    const box = scroller.current;
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    putAt.current = box.scrollTop;
  }, []);

  return { scroller, content, follow };
}
