"use client";

import { useEffect, useRef, useState } from "react";
import type { PlayingRole } from "@/copy";
import { BEAT_MS, BEATS, firstTune, randomTune, sound, type Tune } from "./band";

/** The band's state: its tune, whether it plays, and the beat it is on. Silent until the visitor presses something. */
export function useBand() {
  const [tune, setTune] = useState<Tune>(firstTune);
  const [playing, setPlaying] = useState(false);
  const [beat, setBeat] = useState(-1);
  const audio = useRef<AudioContext | null>(null);
  const latest = useRef(tune);

  useEffect(() => {
    latest.current = tune;
  }, [tune]);

  useEffect(() => {
    if (!playing) return;
    let now = -1;
    const next = () => {
      now = (now + 1) % BEATS;
      setBeat(now);
      for (const role of Object.keys(latest.current) as PlayingRole[]) {
        if (audio.current && latest.current[role][now]) sound(audio.current, role, now);
      }
    };
    const timer = setInterval(next, BEAT_MS);
    // Nobody wants a tune from a tab they left.
    const hide = () => document.hidden && setPlaying(false);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      setBeat(-1);
    };
  }, [playing]);

  useEffect(() => () => void audio.current?.close(), []);

  /** A browser lets a page sound only from a press, so the audio is made by the first one. */
  function wake() {
    audio.current ??= new AudioContext();
    if (audio.current.state === "suspended") void audio.current.resume();
    return audio.current;
  }

  return {
    tune,
    playing,
    beat,
    togglePlaying() {
      wake();
      setPlaying(!playing);
    },
    toggleBeat(role: PlayingRole, at: number) {
      const context = wake();
      const on = !tune[role][at];
      setTune({ ...tune, [role]: tune[role].map((value, index) => (index === at ? on : value)) });
      // While it plays, the beat is heard when its turn comes.
      if (on && !playing) sound(context, role, at);
    },
    another() {
      wake();
      setTune(randomTune());
      setPlaying(true);
    },
  };
}
