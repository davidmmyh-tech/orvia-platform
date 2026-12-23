/**
 * The live connection to the API (docs/features/realtime.md), for the dashboard and the admin: one
 * socket per open page that tells the app something changed so it reads it again. Each app makes its
 * own with `createRealtime`, giving the API's address and how it asks for a ticket (the dashboard as
 * a user, the admin as staff). Listeners hear events by name; `ready` comes each time the socket is
 * in its rooms, after any gap, so a listener reads everything again then. Nothing shown comes from
 * here, only when to ask.
 */
import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

type Listener = (data: unknown) => void;

/** The longest wait before trying again after the API closed the socket (its 15 minutes, or a refused ticket). */
const RETRY_MAX_MS = 30_000;

/**
 * A live connection for one app. `events` are the API's event names (`RealtimeEvent` in
 * `modules/core/realtime`) the app listens for; `ready` is always one.
 */
export function createRealtime<E extends string>(options: { url: string; ticket: () => Promise<string>; events: readonly E[] }) {
  type Name = E | "ready";
  const listeners = new Map<Name, Set<Listener>>();
  const known = new Set<string>(["ready", ...options.events]);

  /** Hands an event to everyone listening for it. The socket calls it; so can a test. */
  function emitRealtime(event: Name, data?: unknown): void {
    for (const listener of listeners.get(event) ?? []) listener(data);
  }

  /** Calls `handler` on each `event` while the component is mounted. */
  function useRealtimeEvent(event: Name, handler: Listener): void {
    const latest = useRef(handler);
    useEffect(() => {
      latest.current = handler;
    });
    useEffect(() => {
      const listener: Listener = (data) => latest.current(data);
      const set = listeners.get(event) ?? new Set();
      set.add(listener);
      listeners.set(event, set);
      return () => void set.delete(listener);
    }, [event]);
  }

  /** Opens the live connection while `enabled` (signed in), with a new ticket each time it connects. */
  function useLiveConnection(enabled: boolean): void {
    useEffect(() => {
      if (!enabled) return;
      let tries = 0;
      let retry: ReturnType<typeof setTimeout> | undefined;
      const socket = io(options.url, {
        path: "/v1/realtime",
        // A ticket is used once: each connection, the first and every one after, asks for its own.
        auth: (send) => void options.ticket().then((ticket) => send({ ticket }), () => send({})),
        reconnectionDelayMax: RETRY_MAX_MS,
      });
      socket.onAny((event: string, data: unknown) => {
        if (event === "ready") tries = 0;
        if (known.has(event)) emitRealtime(event as Name, data);
      });
      // socket.io gives up on its own when the server closed the socket: try again, waiting longer each time.
      socket.on("disconnect", (reason) => {
        if (reason !== "io server disconnect") return;
        tries += 1;
        retry = setTimeout(() => socket.connect(), Math.min(RETRY_MAX_MS, 1000 * 2 ** (tries - 1)));
      });
      return () => {
        clearTimeout(retry);
        socket.disconnect();
      };
    }, [enabled]);
  }

  return { emitRealtime, useRealtimeEvent, useLiveConnection };
}
