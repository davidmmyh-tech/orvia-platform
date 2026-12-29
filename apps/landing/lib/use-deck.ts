"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";

/** How far, in px, a card is pulled before letting go sends it to the back of the deck. */
const FLING = 80;
/** A press that moves less than this, in px, is a click. */
const STILL = 6;
/** How long the card on top takes to leave (`.leaving` in template-deck.module.css), in ms. */
const LEAVE_MS = 240;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A deck of `count` cards of which one is on top: it can be pulled off by hand, or another card
 * asked for. The card on top leaves to a side first, then goes to the back while the asked one
 * takes its place. While it is pulled, its place is written straight to the element (`--dx`).
 */
export function useDeck(count: number) {
  const [top, setTop] = useState(0);
  /** The side the card on top is leaving to (1 right, -1 left); null while it rests. */
  const [leaving, setLeaving] = useState<1 | -1 | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pull = useRef<{ from: number; dx: number } | null>(null);
  const pulled = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  function show(at: number, side: 1 | -1 = 1) {
    const next = (at + count) % count;
    clearTimeout(timer.current);
    if (next === top || calm()) {
      setLeaving(null);
      setTop(next);
      return;
    }
    setLeaving(side);
    timer.current = setTimeout(() => {
      setLeaving(null);
      setTop(next);
    }, LEAVE_MS);
  }

  function letGo(event: PointerEvent<HTMLElement>, fling: boolean) {
    const held = pull.current;
    if (!held) return;
    pull.current = null;
    const card = event.currentTarget;
    card.removeAttribute("data-pulled");
    card.style.removeProperty("--dx");
    if (fling && Math.abs(held.dx) > FLING) show(top + 1, held.dx > 0 ? 1 : -1);
  }

  return {
    top,
    leaving,
    show,
    /** True once after a pull, so the click a browser sends at its end opens nothing. */
    wasPulled: () => {
      const was = pulled.current;
      pulled.current = false;
      return was;
    },
    /** The handlers of the card on top. */
    hand: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        pulled.current = false;
        if (event.button !== 0 || leaving) return;
        pull.current = { from: event.clientX, dx: 0 };
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const held = pull.current;
        if (!held) return;
        held.dx = event.clientX - held.from;
        if (!pulled.current && Math.abs(held.dx) < STILL) return;
        if (!pulled.current) {
          pulled.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          event.currentTarget.setAttribute("data-pulled", "");
        }
        event.currentTarget.style.setProperty("--dx", String(held.dx));
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => letGo(event, true),
      onPointerCancel: (event: PointerEvent<HTMLElement>) => letGo(event, false),
    },
  };
}
