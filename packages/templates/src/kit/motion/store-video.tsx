"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ShownPicture, ShownVideo } from "../view-types.ts";

const REDUCED = "(prefers-reduced-motion: reduce)";
const onReduced = (changed: () => void): (() => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/**
 * A video of the store on one of its pages (docs/features/videos.md, "On the store"): the motion
 * kit's player. The server draws the video's picture and nothing of the video is downloaded until
 * it is near the screen. It always starts muted and plays in its place, never full screen by
 * itself. A video that has sound (music, a voice) gets a button that turns it on, and off again:
 * a browser starts no video with sound by itself, and no page should.
 *
 * Without `controls` it is part of the page's look: it plays by itself while it is on screen,
 * again and again, and stops when it leaves. Where the visitor asked for reduced motion it stays
 * still, with a button that plays it. With `controls` it is something to watch: it has the
 * browser's own controls and waits for the visitor; those controls hold its sound, which is on
 * when it has any, since the visitor is the one who starts it.
 *
 * With no script the same video is there with the browser's controls, so it can still be played.
 * It reads only its props, and keeps playing when the page around it is drawn again with the same
 * video (the editor's preview).
 */
export function StoreVideo({
  video,
  poster = video.poster,
  label,
  playLabel,
  soundLabels,
  controls = false,
  fill = false,
  className = "",
}: {
  video: ShownVideo;
  /** The picture shown before it plays: the video's own, unless the template has a better one of its own. */
  poster?: ShownPicture | null;
  /** What the video is, for someone who cannot see it (`video.label`, or the template's own words). */
  label: string;
  /** The words of the button that plays it under reduced motion (`video.play`). */
  playLabel: string;
  /** The words of the button that turns its sound on, and off (`video.unmute`, `video.mute`). Asked for only by a video that has sound. */
  soundLabels: { on: string; off: string };
  /** The browser's controls, and no playing by itself: a video to watch, not a moving background. */
  controls?: boolean;
  /** Fills the box it is put in, cut to it. Left out: it has its own shape. */
  fill?: boolean;
  className?: string;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const reduced = useSyncExternalStore(
    onReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
  /** The file the visitor asked to play, where it does not play by itself. Another file is not started for them. */
  const [started, setStarted] = useState<string | null>(null);
  const asked = started === video.src;
  /** The file whose sound the visitor turned on. Another file starts muted again. */
  const [unmuted, setUnmuted] = useState<string | null>(null);
  const loud = video.sound === true && unmuted === video.src;
  const loudNow = useRef(loud);
  useEffect(() => {
    loudNow.current = loud;
    if (player.current) player.current.muted = !loud;
  }, [loud]);
  // Plays by itself only as part of the look, and never for someone who asked for less motion.
  const ambient = !controls && !reduced;

  useEffect(() => {
    const element = player.current;
    if (!element) return;
    // Its bytes are asked for once it is about to be seen: a page that never scrolls to it downloads only its picture.
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        element.preload = ambient ? "auto" : "metadata";
      },
      { rootMargin: "300px" },
    );
    near.observe(element);
    const seen = new IntersectionObserver(
      (entries) => {
        const shown = entries[entries.length - 1]?.isIntersecting ?? false;
        if (!shown) return element.pause();
        if (!ambient) return;
        // A browser lets a video start by itself only while it is muted, or once the visitor turned its sound on.
        element.muted = !loudNow.current;
        void element.play().catch(() => {
          // Refused with sound: it plays on without, and the button says so.
          if (!loudNow.current) return;
          setUnmuted(null);
          element.muted = true;
          void element.play().catch(() => undefined);
        });
      },
      { threshold: 0.25 },
    );
    seen.observe(element);
    return () => {
      near.disconnect();
      seen.disconnect();
      element.pause();
    };
    // Only another file, or another way of playing, starts it again: the editor's preview redraws with new settings around it.
  }, [video.src, ambient]);

  const play = () => {
    setStarted(video.src);
    const element = player.current;
    if (!element) return;
    element.muted = true;
    void element.play().catch(() => undefined);
  };

  const shared = {
    src: video.src,
    poster: poster?.src,
    preload: "none",
    // A video to watch waits for the visitor, so its sound is theirs from the start. One that plays by itself is muted until they say.
    muted: controls ? !video.sound : !loud,
    playsInline: true,
    loop: true,
    width: video.width,
    height: video.height,
    className: "absolute inset-0 h-full w-full object-cover",
  } as const;
  return (
    <div data-video={ambient ? "ambient" : "waiting"} className={`relative overflow-hidden ${fill ? "h-full w-full" : "w-full"} ${className}`} style={fill ? undefined : { aspectRatio: `${String(video.width)} / ${String(video.height)}` }}>
      <video ref={player} {...shared} aria-label={label} controls={controls || asked} />
      {/* With no script nothing above can start it: the same video, with the browser's own controls, lies over it. */}
      {!controls && (
        <noscript>
          <video {...shared} aria-label={label} controls />
        </noscript>
      )}
      {video.sound && ambient && (
        <button
          type="button"
          onClick={() => {
            setUnmuted(loud ? null : video.src);
          }}
          aria-pressed={loud}
          aria-label={loud ? soundLabels.off : soundLabels.on}
          data-video-sound={loud ? "on" : "off"}
          className="absolute end-3 bottom-3 inline-flex size-10 items-center justify-center rounded-full bg-s-main text-s-on-main shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main"
        >
          <svg aria-hidden viewBox="0 0 16 16" className="size-5 fill-none stroke-current" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 6h2.5L8 3v10L4.5 10H2z" className="fill-current" />
            {loud ? <path d="M10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.5 6.5 0 0 1 0 9" /> : <path d="M10.5 6l4 4M14.5 6l-4 4" />}
          </svg>
        </button>
      )}
      {!controls && reduced && !asked && (
        <button
          type="button"
          onClick={play}
          aria-label={playLabel}
          className="absolute inset-0 flex h-full w-full items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-s-main"
        >
          <span aria-hidden className="inline-flex size-14 items-center justify-center rounded-full bg-s-main text-s-on-main shadow-sm">
            <svg viewBox="0 0 12 12" className="size-5 fill-current">
              <path d="M3 1.5v9l7.5-4.5z" />
            </svg>
          </span>
        </button>
      )}
    </div>
  );
}
