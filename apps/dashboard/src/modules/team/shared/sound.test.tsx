import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { defaultSound, scriptMaxOf, secondsOf, soundOf, soundToSend, type Storyboard, type VideoOptions, type VideoSound } from "./brief";
import { StoryboardView } from "./brief-view";
import { SoundEditor } from "./sound-editor";
import { TaskWorkCard } from "./task-work";
import type { TaskWork } from "./task.service";

const VOICES = [
  { key: "nour", name: "Nour", languages: ["ar"] },
  { key: "adam", name: "Adam", languages: ["en"] },
] as VideoOptions["sound"]["voice"]["voices"];
const sound = (extra: { music?: Partial<VideoOptions["sound"]["music"]>; voice?: Partial<VideoOptions["sound"]["voice"]> } = {}): VideoOptions["sound"] => ({
  music: { available: true, moodMax: 120, ...extra.music },
  voice: { available: true, languages: ["ar", "en"], languageDefault: "ar", voices: VOICES, charsPerSecond: 13, scriptMax: 585, ...extra.voice },
});
const OPTIONS = { available: true, picturesMax: 6, secondsPerPicture: 5, shapes: [], product: { available: true, maxPhotos: 4, recommendedPhotos: 4, scenesDefault: 1, scenesMax: 3, secondsPerScene: 8 }, sound: sound() } as unknown as VideoOptions;
const scene = (fileId: string) => ({ kind: "picture" as const, fileId, picture: null, line: "" });
const BOARD: Storyboard = { shape: "tall", loop: false, note: "", scenes: [scene("f1"), scene("f2")], sound: defaultSound() };

/** The sound as the editor last handed it over. */
let value: VideoSound;
function Held({ start, options, seconds = 10 }: { start: VideoSound; options?: VideoOptions["sound"]; seconds?: number | null }) {
  const [held, setHeld] = useState(start);
  return (
    <SoundEditor
      value={held}
      options={options}
      seconds={seconds}
      onChange={(next) => {
        value = next;
        setHeld(next);
      }}
    />
  );
}
const show = (ui: React.ReactElement) => renderWithRouter(ui, "/w/w1/team");

const DRAFT = { id: "d1", version: 1, text: "### Clip 1\nA slow push in.", fileId: "v1", pageId: null, preview: false, pictures: [], posts: [], sound: { music: "on", mood: "soft piano", voice: "on", script: "أهلاً بيكم.", language: "ar", voiceKey: "nour" }, credits: 40, createdAt: "2026-01-12T09:00:00.000Z" };
const work = (extra: object = {}) =>
  ({ taskId: "t1", role: "video", campaignId: null, campaignTitle: null, chatId: null, approvedAutomatically: false, what: "", status: "in_review", error: null, changeNote: null, changePicture: null, make: "video", shape: "tall", sourceFileIds: ["f1", "f2"], cleanFileIds: [], brief: { video: BOARD }, direction: null, faceFileIds: [], full: false, soundChangeable: true, changeSound: false, draft: DRAFT, updatedAt: "2026-01-12T09:00:00.000Z", ...extra }) as unknown as TaskWork;

/** docs/features/videos.md, Sound */
describe("a video's sound", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("is light music and no voiceover unless it says otherwise, and no music for a loop", () => {
    expect(defaultSound()).toEqual({ music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } });
    expect(defaultSound(true).music.on).toBe(false);
    // A storyboard that says nothing of sound reads as the default; what it says stands.
    expect(soundOf({ loop: false })).toEqual(defaultSound());
    expect(soundOf({ loop: true }).music.on).toBe(false);
    expect(soundOf({ loop: true, sound: { music: { on: true }, voice: { on: true } } })).toEqual({ music: { on: true, mood: "" }, voice: { on: true, script: null, language: "ar", voice: null } });
  });

  it("is sent with what is empty left out, so the team decides it", () => {
    expect(soundToSend({ loop: false })).toEqual({ music: { on: true }, voice: { on: false } });
    expect(soundToSend({ loop: false, sound: { music: { on: true, mood: "  soft piano " }, voice: { on: true, script: "  ", language: "en", voice: "adam" } } })).toEqual({ music: { on: true, mood: "soft piano" }, voice: { on: true, script: null, language: "en", voice: "adam" } });
    // Music off keeps no mood; a voiceover that is off says only that.
    expect(soundToSend({ loop: false, sound: { music: { on: false, mood: "calm" }, voice: { on: false, script: "Words", language: "en", voice: "adam" } } })).toEqual({ music: { on: false }, voice: { on: false } });
  });

  it("holds a script as long as the video is, by the API's numbers", () => {
    expect(secondsOf(BOARD, OPTIONS)).toBe(10);
    expect(secondsOf({ scenes: [scene("a"), { kind: "product", photos: ["p"], line: "", example: null }] }, OPTIONS)).toBe(13);
    expect(secondsOf(BOARD, undefined)).toBeNull();
    expect(scriptMaxOf(10, OPTIONS.sound.voice)).toBe(130);
    expect(scriptMaxOf(60, OPTIONS.sound.voice)).toBe(585);
    expect(scriptMaxOf(null, OPTIONS.sound.voice)).toBe(585);
  });

  it("is edited: music with its mood, a voiceover with its language, voice and script", async () => {
    await show(<Held start={defaultSound()} options={sound()} />);
    const music = screen.getByRole("switch", { name: "Light music" });
    expect(music).toBeChecked();
    fireEvent.change(screen.getByLabelText("The music's mood (optional)"), { target: { value: "Soft piano" } });
    expect(value.music).toEqual({ on: true, mood: "Soft piano" });
    expect(screen.getByLabelText("The music's mood (optional)")).toHaveAttribute("maxlength", "120");
    fireEvent.click(music);
    expect(value.music.on).toBe(false);
    expect(screen.queryByLabelText("The music's mood (optional)")).not.toBeInTheDocument();

    // A voiceover is off until asked for; its choices open with it.
    const voice = screen.getByRole("switch", { name: "Voiceover" });
    expect(voice).not.toBeChecked();
    expect(screen.queryByLabelText("What the voice says (optional)")).not.toBeInTheDocument();
    fireEvent.click(voice);
    expect(value.voice).toEqual({ on: true, script: null, language: "ar", voice: null });
    expect(screen.getByRole("radio", { name: "Egyptian Arabic" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "English" }));
    expect(value.voice.language).toBe("en");
    const script = screen.getByLabelText("What the voice says (optional)");
    expect(script).toHaveAccessibleDescription("Your words are spoken exactly as you write them. Leave it empty and your team writes it to fit the video. Up to 130 characters for a video of 10 seconds.");
    fireEvent.change(script, { target: { value: "Our gift set is ready." } });
    expect(value.voice.script).toBe("Our gift set is ready.");
    // Longer than the video holds: said at once.
    fireEvent.change(script, { target: { value: "x".repeat(131) } });
    expect(screen.getByRole("alert")).toHaveTextContent("That is 131 characters. This video holds up to 130: shorten it, or add a scene.");
    expect(script).toHaveAttribute("aria-invalid", "true");
  });

  it("says when music can't be added, and does not offer a voiceover nobody can speak", async () => {
    await show(<Held start={defaultSound()} options={sound({ music: { available: false }, voice: { available: false, languages: [], voices: [] } })} />);
    // Music stays asked for: the video is made without it, and that is no failure.
    expect(screen.getByRole("switch", { name: "Light music" })).toBeChecked();
    expect(screen.getByText("Music can't be added right now. Your video is still made, without it.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Voiceover" })).toBeDisabled();
    expect(screen.getByText("A voiceover isn't offered right now.")).toBeInTheDocument();
  });

  it("starts a voiceover in a language a voice speaks", async () => {
    await show(<Held start={defaultSound()} options={sound({ voice: { languages: ["en"], languageDefault: "en", voices: [VOICES[1]!] } })} />);
    fireEvent.click(screen.getByRole("switch", { name: "Voiceover" }));
    expect(value.voice.language).toBe("en");
    expect(screen.queryByRole("radio", { name: "Egyptian Arabic" })).not.toBeInTheDocument();
  });

  it("is shown with the storyboard: what was decided, and what is left to the team", async () => {
    mockApi({});
    const first = await show(<StoryboardView workspaceId="w1" board={BOARD} />);
    expect(screen.getByText("Sound:").parentElement).toHaveTextContent("Sound: Light music · No voiceover");
    first.unmount();
    await show(<StoryboardView workspaceId="w1" board={{ ...BOARD, sound: { music: { on: true, mood: "Soft piano" }, voice: { on: true, script: null, language: "ar", voice: null } } }} />);
    expect(screen.getByText("Sound:").parentElement).toHaveTextContent("Sound: Light music · Voiceover in Egyptian Arabic");
    expect(screen.getByText("Music's mood:").parentElement).toHaveTextContent("Music's mood: Soft piano");
    expect(screen.getByText("The voice says:").parentElement).toHaveTextContent("The voice says: Your team writes it.");
  });

  it("is reviewed with the video: the music's mood, the script the voice says, and why a part is missing", async () => {
    mockApi({});
    const first = await show(<TaskWorkCard workspaceId="w1" work={work()} />);
    expect(screen.getByText("The video's sound").parentElement).toHaveTextContent("Light music (soft piano) · Voiceover in Egyptian Arabic");
    expect(screen.getByText("أهلاً بيكم.")).toBeInTheDocument();
    first.unmount();
    await show(<TaskWorkCard workspaceId="w1" work={work({ draft: { ...DRAFT, sound: { music: "unavailable", mood: null, voice: "failed", script: null, language: null, voiceKey: null } } })} />);
    expect(screen.getByText("The video's sound").parentElement).toHaveTextContent("No music · No voiceover");
    expect(screen.getByText("Music could not be added: it isn't available right now. The video was made without it.")).toBeInTheDocument();
    expect(screen.getByText("The voiceover was not made this time. Change the sound to try again; the video itself stays.")).toBeInTheDocument();
  });

  it("is changed alone from the review: the video stays, and only the sound is sent to be made again", async () => {
    let sent: unknown = null;
    mockApi({
      "GET /v1/workspaces/w1/team/video-work/options": () => ok(OPTIONS),
      "POST /v1/workspaces/w1/team/video-work/t1/sound": async (request) => {
        sent = await request.json();
        return ok(work({ status: "changes_requested", changeSound: true, soundChangeable: false }));
      },
    });
    await show(<TaskWorkCard workspaceId="w1" work={work()} />);
    fireEvent.click(screen.getByRole("button", { name: "Change the sound: Video" }));
    const dialog = await screen.findByRole("dialog", { name: "Change the sound" });
    expect(within(dialog).getByText("The video itself stays as it is. Only its sound is made again, and only that uses credits.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("switch", { name: "Light music" }));
    fireEvent.click(within(dialog).getByRole("switch", { name: "Voiceover" }));
    fireEvent.change(within(dialog).getByLabelText("What the voice says (optional)"), { target: { value: "أهلاً بيكم في الشتا." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Make the sound again" }));
    await waitFor(() => expect(sent).toEqual({ sound: { music: { on: false }, voice: { on: true, script: "أهلاً بيكم في الشتا.", language: "ar", voice: null } } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("is not offered for change once the video without its sound is gone, and says so while it is made again", async () => {
    mockApi({});
    const first = await show(<TaskWorkCard workspaceId="w1" work={work({ soundChangeable: false })} />);
    expect(screen.queryByRole("button", { name: /Change the sound/ })).not.toBeInTheDocument();
    first.unmount();
    await show(<TaskWorkCard workspaceId="w1" work={work({ status: "changes_requested", changeSound: true, soundChangeable: false })} />);
    expect(screen.getByText("Your team is making the sound again. The video itself stays as it is.")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    await show(<Held start={{ ...defaultSound(), voice: { on: true, script: null, language: "ar", voice: null } }} options={sound()} />);
    expect(screen.getByRole("switch", { name: "موسيقى خفيفة" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "تعليق صوتي" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "العربي المصري" })).toBeChecked();
    expect(screen.getByLabelText("الصوت هيقول إيه (اختياري)")).toBeInTheDocument();
  });
});
