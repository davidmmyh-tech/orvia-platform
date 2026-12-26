import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ShownVideo } from "../view-types.ts";
import { StoreVideo } from "./store-video.tsx";

const video: ShownVideo = { src: "/media/v/video", poster: { src: "/media/v", width: 480, height: 270 }, width: 1280, height: 720 };
const draw = (shown: ShownVideo, controls = false) => renderToStaticMarkup(<StoreVideo video={shown} label="A video from the store" playLabel="Play the video" soundLabels={{ on: "Turn the sound on", off: "Turn the sound off" }} controls={controls} />);
const first = (html: string) => /<video[^>]*>/.exec(html)![0];

describe("StoreVideo's sound", () => {
  it("starts a video that plays by itself muted, and offers its sound only when it has any", () => {
    const silent = draw(video);
    expect(first(silent)).toContain("muted");
    expect(silent).not.toContain("data-video-sound");
    const withSound = draw({ ...video, sound: true });
    // Still muted: a page starts no sound by itself.
    expect(first(withSound)).toContain("muted");
    expect(withSound).toContain('data-video-sound="off"');
    expect(withSound).toContain('aria-label="Turn the sound on"');
    expect(withSound).toContain('aria-pressed="false"');
  });

  it("leaves the sound of a video to watch to the browser's controls: on when it has any, since the visitor starts it", () => {
    const withSound = draw({ ...video, sound: true }, true);
    expect(first(withSound)).toContain("controls");
    expect(first(withSound)).not.toContain("muted");
    expect(withSound).not.toContain("data-video-sound");
    expect(first(draw(video, true))).toContain("muted");
  });
});
