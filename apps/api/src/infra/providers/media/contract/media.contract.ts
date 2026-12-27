import sharp from "sharp";
import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderError, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { type FileKind, type ImageRequest, looksLike, MediaErrorCode, type MediaProvider, type MediaResult, type Model3dRequest, type MusicRequest, SOUND_KINDS, SPEECH_LANGUAGES, type SpeechRequest, type VideoRequest } from "../media.port";

/**
 * Builds the adapter under test. Its backend (the simulator, or a fake vendor API) must make a file
 * for any prompt, and follow the simulator's markers in the prompt: `+unavailable` fails before the
 * task is taken, `+refused` is refused for its content, `+nofunds` for an empty balance, `+failed`
 * is a task taken that could not finish. It joins the clips it made, and mixes onto a joined video
 * (or a video handed as its bytes) the music and the voice it made; a voice's text follows the same
 * markers as a prompt. Its default models and its sound models have published prices, and the model
 * `simulated-missing` (or any name the backend does not know) has none.
 */
export type MediaContractSetup = (log: ProviderLog) => MediaProvider;

const PROMPT = "a quiet test picture, nobody in it";
const SCRIPT = "A quiet test line, spoken once.";
const KINDS = ["image", "model3d", "video"] as const satisfies readonly FileKind[];
// A 1×1 PNG: the smallest picture of the object.
const PHOTO = { bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"), mimeType: "image/png" as const };

async function image(provider: MediaProvider, overrides: Partial<ImageRequest> = {}): Promise<ImageRequest> {
  const model = provider.defaultModels.image;
  const facts = await provider.facts(model);
  return { model, profile: facts.profile, prompt: PROMPT, width: 256, height: 256, format: "png", ...overrides };
}
async function model3d(provider: MediaProvider, overrides: Partial<Model3dRequest> = {}): Promise<Model3dRequest> {
  const model = provider.defaultModels.model3d;
  const facts = await provider.facts(model);
  return { model, profile: facts.profile, ...(facts.takesPrompt ? { prompt: PROMPT } : {}), ...(facts.maxInputs > 0 ? { inputs: [PHOTO] } : {}), ...overrides };
}
/** A clip of the default video model's shortest length, at its cheapest resolution. */
async function video(provider: MediaProvider, overrides: Partial<VideoRequest> = {}): Promise<VideoRequest> {
  const model = provider.defaultModels.video;
  const facts = await provider.facts(model);
  return { model, profile: facts.profile, prompt: PROMPT, input: PHOTO, seconds: facts.seconds!.min, ...(facts.qualities[0] ? { resolution: facts.qualities[0] } : {}), ...overrides };
}

/** A piece of music from the adapter's music model, as long as a short video. */
async function music(provider: MediaProvider, overrides: Partial<MusicRequest> = {}): Promise<MusicRequest> {
  const model = provider.soundModels.music;
  const facts = await provider.facts(model);
  return { model, profile: facts.profile, prompt: "calm and light, instrumental", seconds: 10, ...overrides };
}
/** A line spoken by the first voice of the adapter's speech model, in the first language that voice is offered for. */
async function speech(provider: MediaProvider, overrides: Partial<SpeechRequest> = {}): Promise<SpeechRequest> {
  const model = provider.soundModels.speech;
  const facts = await provider.facts(model);
  const voice = facts.voices[0]!;
  return { model, profile: facts.profile, text: SCRIPT, language: voice.languages[0]!, voice: voice.key, ...overrides };
}
/** Two clips joined: a video without sound, as a mix takes it. */
async function joined(provider: MediaProvider): Promise<MediaResult> {
  const request = await video(provider);
  const [first, second] = [await provider.generateVideo(request), await provider.generateVideo(request)];
  return provider.joinVideos({ refs: [first.ref!, second.ref!], width: 720, height: 1280 });
}

/** One suite every media adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describeMediaContract(name: string, setup: MediaContractSetup): void {
  describe(`${name}: media contract`, () => {
    it("makes one picture in the format asked, with its id at the provider and its cost", async () => {
      const provider = setup(recordingLog());
      for (const format of ["png", "jpeg", "webp"] as const) {
        const result = await provider.generateImage(await image(provider, { format }));
        expect(looksLike(result.file.bytes, format)).toBe(true);
        expect(result.file.mimeType).toBe(`image/${format}`);
        expect(result.file.extension).toBe(format === "jpeg" ? "jpg" : format);
        expect(result.taskId).toMatch(/\S/);
        expect(result.costMicroUsd === null || (Number.isInteger(result.costMicroUsd) && result.costMicroUsd >= 0)).toBe(true);
      }
    });

    it("makes one 3D model, as a GLB file", async () => {
      const provider = setup(recordingLog());
      const result = await provider.generate3d(await model3d(provider));
      expect(looksLike(result.file.bytes, "glb")).toBe(true);
      expect(result.file).toMatchObject({ mimeType: "model/gltf-binary", extension: "glb" });
      expect(result.taskId).toMatch(/\S/);
    });

    it("makes a preview and a full 3D model, with a seed, from the same request", async () => {
      const provider = setup(recordingLog());
      const request = await model3d(provider);
      for (const detail of ["preview", "full"] as const) {
        const result = await provider.generate3d({ ...request, detail, seed: 7 });
        expect(looksLike(result.file.bytes, "glb")).toBe(true);
      }
    });

    it("makes one clip from a first frame, as an MP4 file, with what it is joined by", async () => {
      const provider = setup(recordingLog());
      const result = await provider.generateVideo(await video(provider));
      expect(looksLike(result.file.bytes, "mp4")).toBe(true);
      expect(result.file).toMatchObject({ mimeType: "video/mp4", extension: "mp4" });
      expect(result.taskId).toMatch(/\S/);
      expect(result.ref).toMatch(/\S/);
      expect(result.costMicroUsd === null || (Number.isInteger(result.costMicroUsd) && result.costMicroUsd >= 0)).toBe(true);
      // Only a clip can be joined.
      expect((await provider.generateImage(await image(provider))).ref).toBeNull();
      expect((await provider.generate3d(await model3d(provider))).ref).toBeNull();
    });

    it("joins two clips into one MP4 file, with its own id and cost, and what sound is mixed onto it by", async () => {
      const provider = setup(recordingLog());
      const request = await video(provider);
      const [first, second] = [await provider.generateVideo(request), await provider.generateVideo(request)];
      expect(first.ref).not.toBe(second.ref);
      const joined = await provider.joinVideos({ refs: [first.ref!, second.ref!], width: 720, height: 1280 });
      expect(looksLike(joined.file.bytes, "mp4")).toBe(true);
      expect(joined.file).toMatchObject({ mimeType: "video/mp4", extension: "mp4" });
      expect(joined.ref).toMatch(/\S/);
      expect(joined.taskId).toMatch(/\S/);
      expect([first.taskId, second.taskId]).not.toContain(joined.taskId);
      expect(joined.costMicroUsd === null || (Number.isInteger(joined.costMicroUsd) && joined.costMicroUsd >= 0)).toBe(true);
    });

    it("refuses to join clips it did not make, one clip alone, or more than ten", async () => {
      const provider = setup(recordingLog());
      const clip = await provider.generateVideo(await video(provider));
      await expect(provider.joinVideos({ refs: ["not-a-clip", "nor-this"], width: 720, height: 1280 })).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.joinVideos({ refs: [clip.ref!], width: 720, height: 1280 })).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.joinVideos({ refs: Array.from({ length: 11 }, () => clip.ref!), width: 720, height: 1280 })).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("joins with a picture laid over the clips and a still after the last, also for one clip alone; and refuses an overlay that is no PNG or an ending of no whole length", async () => {
      const provider = setup(recordingLog());
      const request = await video(provider);
      const [first, second] = [await provider.generateVideo(request), await provider.generateVideo(request)];
      const overlay = { bytes: await sharp({ create: { width: 720, height: 1280, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer(), mimeType: "image/png" as const };
      const card = { bytes: await sharp({ create: { width: 720, height: 1280, channels: 3, background: { r: 11, g: 93, b: 59 } } }).png().toBuffer(), mimeType: "image/png" as const };
      for (const refs of [[first.ref!, second.ref!], [first.ref!]]) {
        const joined = await provider.joinVideos({ refs, width: 720, height: 1280, overlay, ending: { picture: card, seconds: 3 } });
        expect(looksLike(joined.file.bytes, "mp4")).toBe(true);
        expect(joined.ref).toMatch(/\S/);
      }
      expect(looksLike((await provider.joinVideos({ refs: [first.ref!], width: 720, height: 1280, overlay })).file.bytes, "mp4")).toBe(true);
      expect(looksLike((await provider.joinVideos({ refs: [first.ref!], width: 720, height: 1280, ending: { picture: card, seconds: 3 } })).file.bytes, "mp4")).toBe(true);
      await expect(provider.joinVideos({ refs: [first.ref!, second.ref!], width: 720, height: 1280, overlay: { bytes: Buffer.from("not a picture"), mimeType: "image/png" } })).rejects.toBeInstanceOf(ProviderRejected);
      for (const seconds of [0, 2.5, 11]) await expect(provider.joinVideos({ refs: [first.ref!, second.ref!], width: 720, height: 1280, ending: { picture: card, seconds } })).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("moves a clip from its first picture to its last, where the model takes one, and writes one clip alone again for a page's scroll", async () => {
      const provider = setup(recordingLog());
      const request = await video(provider);
      expect((await provider.facts(request.model)).lastFrame).toBe(true);
      const clip = await provider.generateVideo({ ...request, last: PHOTO });
      expect(looksLike(clip.file.bytes, "mp4")).toBe(true);
      const film = await provider.joinVideos({ refs: [clip.ref!], width: 1600, height: 900, scrub: true });
      expect(looksLike(film.file.bytes, "mp4")).toBe(true);
      // Only a video is moved from one picture to another.
      expect((await provider.facts(provider.defaultModels.image)).lastFrame).toBe(false);
    });

    it("makes one piece of music, as an MP3 file, with what it is mixed by", async () => {
      const provider = setup(recordingLog());
      const result = await provider.generateMusic(await music(provider));
      expect(looksLike(result.file.bytes, "mp3")).toBe(true);
      expect(result.file).toMatchObject({ mimeType: "audio/mpeg", extension: "mp3" });
      expect(result.taskId).toMatch(/\S/);
      expect(result.ref).toMatch(/\S/);
      expect(result.costMicroUsd === null || (Number.isInteger(result.costMicroUsd) && result.costMicroUsd >= 0)).toBe(true);
    });

    it("speaks one text in a voice its model lists, as an MP3 file, in every language the voice is offered for", async () => {
      const provider = setup(recordingLog());
      const facts = await provider.facts(provider.soundModels.speech);
      const voice = facts.voices[0]!;
      for (const language of voice.languages) {
        const result = await provider.generateSpeech(await speech(provider, { language, voice: voice.key }));
        expect(looksLike(result.file.bytes, "mp3")).toBe(true);
        expect(result.file).toMatchObject({ mimeType: "audio/mpeg", extension: "mp3" });
        expect(result.ref).toMatch(/\S/);
        expect(result.costMicroUsd === null || (Number.isInteger(result.costMicroUsd) && result.costMicroUsd >= 0)).toBe(true);
      }
    });

    it("refuses a voice its model does not have, and a text with nothing in it", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateSpeech(await speech(provider, { voice: "nobody-by-this-name" }))).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.generateSpeech(await speech(provider, { text: "  " }))).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("mixes music, a voice or both onto a joined video, as one MP4 file with its own id and cost", async () => {
      const provider = setup(recordingLog());
      const silent = await joined(provider);
      const [bed, voice] = [await provider.generateMusic(await music(provider)), await provider.generateSpeech(await speech(provider))];
      for (const sound of [{ music: bed.ref, voice: null }, { music: null, voice: voice.ref }, { music: bed.ref, voice: voice.ref }]) {
        const mixed = await provider.mixVideo({ video: { ref: silent.ref! }, ...sound, seconds: 10 });
        expect(looksLike(mixed.file.bytes, "mp4")).toBe(true);
        expect(mixed.file).toMatchObject({ mimeType: "video/mp4", extension: "mp4" });
        expect(mixed.ref).toBeNull();
        expect([silent.taskId, bed.taskId, voice.taskId]).not.toContain(mixed.taskId);
        expect(mixed.costMicroUsd === null || (Number.isInteger(mixed.costMicroUsd) && mixed.costMicroUsd >= 0)).toBe(true);
      }
    });

    it("mixes sound onto a video handed as its own bytes: one it made earlier and no longer holds", async () => {
      const provider = setup(recordingLog());
      const silent = await joined(provider);
      const bed = await provider.generateMusic(await music(provider));
      const mixed = await provider.mixVideo({ video: { bytes: silent.file.bytes }, music: bed.ref, voice: null, seconds: 10 });
      expect(looksLike(mixed.file.bytes, "mp4")).toBe(true);
      expect(mixed.ref).toBeNull();
    });

    it("refuses a mix with neither music nor a voice, or with what it did not make", async () => {
      const provider = setup(recordingLog());
      const silent = await joined(provider);
      const bed = await provider.generateMusic(await music(provider));
      await expect(provider.mixVideo({ video: { ref: silent.ref! }, music: null, voice: null, seconds: 10 })).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.mixVideo({ video: { ref: silent.ref! }, music: "not-music", voice: null, seconds: 10 })).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.mixVideo({ video: { ref: "not-a-video" }, music: bed.ref, voice: null, seconds: 10 })).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("fails music and a voice the way it fails a picture: down, refused, a task that cannot finish", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateMusic(await music(provider, { prompt: "calm +unavailable" }))).rejects.toBeInstanceOf(ProviderUnavailable);
      await expect(provider.generateMusic(await music(provider, { prompt: "calm +refused" }))).rejects.toMatchObject({ errorCode: MediaErrorCode.contentRejected });
      await expect(provider.generateMusic(await music(provider, { prompt: "calm +failed" }))).rejects.toMatchObject({ errorCode: MediaErrorCode.generationFailed });
      await expect(provider.generateSpeech(await speech(provider, { text: `${SCRIPT} +unavailable` }))).rejects.toBeInstanceOf(ProviderUnavailable);
      await expect(provider.generateSpeech(await speech(provider, { text: `${SCRIPT} +refused` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.contentRejected });
      await expect(provider.generateSpeech(await speech(provider, { text: `${SCRIPT} +nofunds` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.balanceEmpty });
    });

    it("says what its sound models are: music priced by the piece or the second, speech by the text, with voices for the languages offered", async () => {
      const provider = setup(recordingLog());
      const bed = await provider.facts(provider.soundModels.music);
      expect(bed).toMatchObject({ model: provider.soundModels.music, kind: "music", voices: [], textMax: null });
      expect(bed.prices.some((price) => (price.unit === "output" || price.unit === "second") && !price.extra)).toBe(true);
      expect(bed.seconds === null || (bed.seconds.min >= 1 && bed.seconds.max >= bed.seconds.min)).toBe(true);

      const spoken = await provider.facts(provider.soundModels.speech);
      expect(spoken).toMatchObject({ model: provider.soundModels.speech, kind: "speech", seconds: null });
      expect(spoken.prices.some((price) => (price.unit === "character" || price.unit === "byte" || price.unit === "output") && !price.extra)).toBe(true);
      expect(spoken.voices.length).toBeGreaterThan(0);
      expect(new Set(spoken.voices.map((voice) => voice.key)).size).toBe(spoken.voices.length);
      for (const voice of spoken.voices) {
        expect(voice.key).not.toBe("");
        expect(voice.name).not.toBe("");
        expect(voice.languages.length).toBeGreaterThan(0);
        expect(voice.languages.every((language) => (SPEECH_LANGUAGES as readonly string[]).includes(language))).toBe(true);
      }
      expect(spoken.textMax === null || (Number.isInteger(spoken.textMax) && spoken.textMax > 0)).toBe(true);
      for (const facts of [bed, spoken]) {
        for (const price of facts.prices) expect(Number.isInteger(price.microUsd) && price.microUsd >= 0).toBe(true);
        expect(JSON.parse(JSON.stringify(facts.profile))).toEqual(facts.profile);
      }
      // A model that makes pictures has no voices.
      expect(await provider.facts(provider.defaultModels.image)).toMatchObject({ voices: [], textMax: null });
    });

    it("lists the sound models staff can choose, its own among them, and has no default for sound", async () => {
      const provider = setup(recordingLog());
      for (const kind of SOUND_KINDS) {
        const models = await provider.models(kind);
        expect(models.map((option) => option.model)).toContain(provider.soundModels[kind]);
        for (const option of models) expect(option.kind).toBe(kind);
        expect(kind in provider.defaultModels).toBe(false);
      }
    });

    it("writes a recording down as text, with its id and its cost, and refuses one with nothing in it", async () => {
      const log = recordingLog();
      const provider = setup(log);
      const model = provider.soundModels.transcript;
      const facts = await provider.facts(model);
      expect(facts).toMatchObject({ model, kind: "transcript", voices: [] });
      expect(facts.prices.some((price) => price.unit === "second" && !price.extra)).toBe(true);
      const request = { model, profile: facts.profile, audio: { bytes: Buffer.from("OggS a quiet test recording"), mimeType: "audio/ogg" } };
      const heard = await provider.transcribe(request);
      expect(heard.text).toMatch(/\S/);
      expect(heard.taskId).toMatch(/\S/);
      expect(heard.costMicroUsd === null || (Number.isInteger(heard.costMicroUsd) && heard.costMicroUsd >= 0)).toBe(true);
      expect(log.text()).not.toContain(heard.text);
      await expect(provider.transcribe({ ...request, audio: { ...request.audio, bytes: Buffer.alloc(0) } })).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("never logs a script or the words music is asked with", async () => {
      const log = recordingLog();
      const provider = setup(log);
      await provider.generateSpeech(await speech(provider));
      await provider.generateMusic(await music(provider, { prompt: "a mood nobody should read in a log" }));
      expect(log.text()).not.toContain("quiet test line");
      expect(log.text()).not.toContain("nobody should read");
      expect(log.lines.length).toBeGreaterThan(0);
    });

    it("fails a clip the way it fails a picture: down, refused, a task that cannot finish", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateVideo(await video(provider, { prompt: `${PROMPT} +unavailable` }))).rejects.toBeInstanceOf(ProviderUnavailable);
      await expect(provider.generateVideo(await video(provider, { prompt: `${PROMPT} +refused` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.contentRejected });
      await expect(provider.generateVideo(await video(provider, { prompt: `${PROMPT} +nofunds` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.balanceEmpty });
      await expect(provider.generateVideo(await video(provider, { prompt: `${PROMPT} +failed` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.generationFailed });
    });

    it("gives each call its own id", async () => {
      const provider = setup(recordingLog());
      const request = await image(provider);
      const [first, second] = [await provider.generateImage(request), await provider.generateImage(request)];
      expect(first.taskId).not.toBe(second.taskId);
    });

    it("fails with ProviderUnavailable when the provider is down", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +unavailable` }))).rejects.toBeInstanceOf(ProviderUnavailable);
    });

    it("fails with ProviderRejected when the content is refused, or the balance is empty", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +refused` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.contentRejected });
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +refused` }))).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +nofunds` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.balanceEmpty });
    });

    it("fails with a ProviderError, and no file, when a task that was taken cannot finish", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +failed` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.generationFailed });
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +failed` }))).rejects.toBeInstanceOf(ProviderError);
    });

    it("stops waiting when the signal aborts", async () => {
      const provider = setup(recordingLog());
      const controller = new AbortController();
      controller.abort();
      await expect(provider.generateImage(await image(provider, { signal: controller.signal }))).rejects.toThrow();
    });

    it("never logs the prompt", async () => {
      const log = recordingLog();
      const provider = setup(log);
      await provider.generateImage(await image(provider));
      await provider.generateImage(await image(provider, { prompt: `${PROMPT} +refused` })).catch(() => undefined);
      await provider.generateVideo(await video(provider));
      expect(log.text()).not.toContain("quiet test picture");
      expect(log.lines.length).toBeGreaterThan(0);
    });

    it("names itself and a default model of each kind", () => {
      const provider = setup(recordingLog());
      expect(provider.name).not.toBe("");
      expect(provider.defaultModels.image).not.toBe("");
      expect(provider.defaultModels.model3d).not.toBe("");
      expect(provider.defaultModels.video).not.toBe("");
    });

    it("gives its default models' prices as whole micro-dollars, with a price for the file itself", async () => {
      const provider = setup(recordingLog());
      for (const kind of KINDS) {
        const facts = await provider.facts(provider.defaultModels[kind]);
        expect(facts).toMatchObject({ model: provider.defaultModels[kind], kind });
        // A video is priced by the second, the others by the file.
        expect(facts.prices.some((price) => price.unit === (kind === "video" ? "second" : "output") && !price.extra)).toBe(true);
        for (const price of facts.prices) {
          expect(Number.isInteger(price.microUsd)).toBe(true);
          expect(price.microUsd).toBeGreaterThanOrEqual(0);
        }
        expect(Number.isInteger(facts.maxInputs)).toBe(true);
        // What comes back from a database row: plain data only.
        expect(JSON.parse(JSON.stringify(facts.profile))).toEqual(facts.profile);
      }
    });

    it("says how long a clip its default video model makes, what it is priced by, and that it takes one picture", async () => {
      const provider = setup(recordingLog());
      const facts = await provider.facts(provider.defaultModels.video);
      expect(Number.isInteger(facts.seconds!.min) && Number.isInteger(facts.seconds!.max)).toBe(true);
      expect(facts.seconds!.min).toBeGreaterThanOrEqual(1);
      expect(facts.seconds!.max).toBeGreaterThanOrEqual(facts.seconds!.min);
      expect(facts.maxInputs).toBe(1);
      // Its resolutions, cheapest first, each one a price is listed for.
      const perSecond = (resolution: string) => Math.min(...facts.prices.filter((price) => price.unit === "second" && (price.quality === null || price.quality === resolution)).map((price) => price.microUsd));
      const costs = facts.qualities.map(perSecond);
      expect(costs.every(Number.isFinite)).toBe(true);
      expect([...costs].sort((a, b) => a - b)).toEqual(costs);
      for (const kind of ["image", "model3d"] as const) expect((await provider.facts(provider.defaultModels[kind])).seconds).toBeNull();
    });

    it("lists the models of each kind staff can choose, its default among them", async () => {
      const provider = setup(recordingLog());
      for (const kind of KINDS) {
        const models = await provider.models(kind);
        expect(models.map((option) => option.model)).toContain(provider.defaultModels[kind]);
        expect(models.map((option) => option.model)).not.toContain("simulated-missing");
        for (const option of models) {
          expect(option.kind).toBe(kind);
          expect(option.name).not.toBe("");
        }
        expect(new Set(models.map((option) => option.model)).size).toBe(models.length);
      }
    });

    it("refuses a model it does not offer with ProviderRejected", async () => {
      const provider = setup(recordingLog());
      await expect(provider.facts("simulated-missing")).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.facts("simulated-missing")).rejects.toMatchObject({ errorCode: MediaErrorCode.modelMissing });
    });
  });
}
