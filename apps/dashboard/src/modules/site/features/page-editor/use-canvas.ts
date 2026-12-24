import { directionOf, type Language, type ResolvedTheme } from "@orvistra/templates";
import { useCallback, useEffect, useRef, useState } from "react";
import { fileUrl } from "@/lib/files/files.service";
import { loadFonts } from "@/lib/font-preview";
import type { PageSource } from "../../shared/pages.service";
import type { Canvas, StandIn } from "./canvas";
import { canvasCss } from "./canvas-look";
import type { ElementInfo } from "./element-rules";

interface Options {
  workspaceId: string;
  language: Language;
  source: PageSource;
  theme: ResolvedTheme;
  templateCss: string;
  standIn: (attributes: Readonly<Record<string, string>>) => StandIn;
  onChange: (source: PageSource) => void;
  onAskPicture: () => void;
}

/** The canvas in a box of the page, its state as React reads it. The library is loaded here, with the store's fonts. No markup. */
export function useCanvas(options: Options) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [canvas, setCanvas] = useState<Canvas | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [element, setElement] = useState<ElementInfo | null>(null);
  const [history, setHistory] = useState({ undo: false, redo: false });
  const [typing, setTyping] = useState(false);
  const [empty, setEmpty] = useState(options.source.html.trim() === "");
  // The canvas is made once and asks for the newest of these each time.
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!box) return;
    let made: Canvas | null = null;
    let left = false;
    const { language, source, theme, templateCss, workspaceId } = latest.current;
    void (async () => {
      try {
        const [{ createCanvas }] = await Promise.all([
          import("./canvas"),
          loadFonts([theme.headingFont, theme.bodyFont]),
        ]);
        if (left) return;
        made = createCanvas({
          container: box,
          ...source,
          language,
          direction: directionOf(language),
          look: canvasCss(
            theme,
            templateCss,
            getComputedStyle(box).getPropertyValue("--primary").trim() || "currentcolor",
          ),
          standIn: (attributes) => latest.current.standIn(attributes),
          pictureUrl: (id) => fileUrl(workspaceId, { id, hasThumbnail: false }, false),
          onReady: () => !left && setCanvas(made),
          onChange: (now) => {
            setEmpty(now.html.trim() === "");
            latest.current.onChange(now);
          },
          onSelect: setElement,
          onHistory: setHistory,
          onTyping: setTyping,
          onAskPicture: () => latest.current.onAskPicture(),
        });
      } catch {
        if (!left) setFailed(true);
      }
    })();
    return () => {
      left = true;
      setCanvas(null);
      setElement(null);
      made?.destroy();
    };
  }, [box, attempt]);

  // What the blocks name may be read after they are drawn, or change.
  const { standIn } = options;
  useEffect(() => canvas?.refresh(), [canvas, standIn]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((count) => count + 1);
  }, []);
  return { setBox, canvas, failed, retry, element, history, typing, empty };
}
