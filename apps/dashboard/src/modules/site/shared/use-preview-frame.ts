import { type EditorMessage, readPreviewMessage, type ReadyMessage } from "@orvistra/templates";
import { useCallback, useEffect, useMemo, useRef } from "react";

/**
 * Speaking to the store's preview in a frame (sites/editor.md): the store's real page, on another
 * origin, sent what to draw. Messages go to the preview's own origin only, and are heard only from
 * this frame. `onReady`: a page of the preview has loaded (the first one, or another after a link
 * in it), which page in which language and the pages it can go to, and waits to be sent its
 * settings. Give it a stable function.
 */
export function usePreviewFrame(
  previewUrl: string | undefined,
  onReady: (ready: ReadyMessage) => void,
) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  /** Given to the frame as its `ref`. */
  const setFrame = useCallback((element: HTMLIFrameElement | null) => {
    frame.current = element;
  }, []);
  const origin = useMemo(() => (previewUrl ? new URL(previewUrl).origin : null), [previewUrl]);

  const send = useCallback(
    (message: EditorMessage) => {
      if (origin) frame.current?.contentWindow?.postMessage(message, origin);
    },
    [origin],
  );

  useEffect(() => {
    if (!origin) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      const message = readPreviewMessage(event.data);
      if (message) onReady(message);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [origin, onReady]);

  return { setFrame, send };
}
