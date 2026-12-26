import { z } from "zod";
import type { AiMediaPrice, AiMediaState, AiModelOption, AiModelRates, AiSetting, SetAiSettingsBody } from "../../shared/ai.service";

/**
 * The AI settings (ai-and-chat.md, Cost), typed in US dollars and sent in millionths of a dollar.
 * Empty leaves an amount unset: AI actions stay refused until what a credit covers and the daily
 * cap are set. Token prices are not typed here: they are read from the provider. Pure.
 */

const MICRO = 1_000_000;
/** Whole dollars up to a million, and up to 6 decimals (one millionth). */
const PATTERN = /^\d{1,7}(\.\d{1,6})?$/;

export const toMicro = (text: string): number | null => {
  const clean = text.trim().replaceAll(",", "");
  if (!PATTERN.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  return Number(whole) * MICRO + Number(fraction.padEnd(6, "0"));
};

/** The share of input tokens the provider read from its cache, as a whole percentage; null with no input. */
export const cacheShare = (cachedTokens: number, inputTokens: number): number | null => (inputTokens > 0 ? Math.round((cachedTokens / inputTokens) * 100) : null);

export const usdText = (micro: number): string => {
  const whole = Math.floor(micro / MICRO);
  const fraction = String(micro % MICRO)
    .padStart(6, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
};

const dollars = (min: number) =>
  z
    .string()
    .trim()
    .refine(
      (text) => {
        if (text === "") return true;
        const micro = toMicro(text);
        return micro !== null && micro >= min && micro <= 1_000_000 * MICRO;
      },
      `Enter an amount in US dollars${min ? " above 0" : ""}, like 0.50 or 0.000001.`,
    );

/** The provider's name for a model (for example an AIR id such as anthropic:claude@haiku-4.5). Empty: the default. */
const modelId = z
  .string()
  .trim()
  .max(120, "A model id is at most 120 characters.")
  .regex(/^([A-Za-z0-9][A-Za-z0-9:@._-]*)?$/, "Enter the model's id, like anthropic:claude@haiku-4.5, or leave it empty for the default.");

/**
 * The models the select offers: the provider's list, and the model saved now when the provider no
 * longer lists it (so opening the form never changes it by itself).
 */
export function textModelOptions(offered: AiModelOption[], saved: string | null): Array<AiModelOption & { offered: boolean }> {
  const options = offered.map((option) => ({ ...option, offered: true }));
  if (saved && !offered.some((option) => option.model === saved)) options.push({ model: saved, name: saved, creator: null, offered: false });
  return options;
}

/** What the select shows for a model: its name, and who makes it. */
export const modelLabel = (option: AiModelOption): string => (option.creator ? `${option.name} (${option.creator})` : option.name);

export const MEDIA_KIND_NAME: Record<AiMediaState["kind"], string> = { image: "Designs", model3d: "3D models", video: "Videos", music: "Video music", speech: "Video voiceover", transcript: "Spoken messages" };

/** The kinds with no default: a model is used only once staff choose one. */
export const hasNoDefault = (kind: AiMediaState["kind"]): boolean => isSoundKind(kind) || kind === "transcript";

/** The kinds that are a video's sound: their calls are counted with the video they belong to. */
export const isSoundKind = (kind: AiMediaState["kind"]): kind is "music" | "speech" => kind === "music" || kind === "speech";

const CHARGED: Record<AiMediaPrice["unit"], string> = { output: "For the file", input: "For each picture sent", megapixel: "For each megapixel", second: "For each second", character: "For each character spoken", byte: "For each byte of the text spoken" };

/** One published price of a media model, in words: what it is charged for, and how much. */
export const priceText = (price: Pick<AiMediaPrice, "microUsd" | "unit" | "extra" | "measured">): { charged: string; amount: string } => ({
  charged: `${CHARGED[price.unit]}${price.extra ? ", added on top" : ""}${price.measured ? ", measured on one run" : ""}`,
  amount: `$${usdText(price.microUsd)}`,
});

export const aiSettingsSchema = z.object({
  textModel: modelId,
  imageModel: modelId,
  model3dModel: modelId,
  videoModel: modelId,
  musicModel: modelId,
  speechModel: modelId,
  transcriptModel: modelId,
  credit: dollars(1),
  cap: dollars(1),
  balanceAlert: dollars(1),
});
export type AiSettingsValues = z.infer<typeof aiSettingsSchema>;

const text = (micro: number | null) => (micro === null ? "" : usdText(micro));
const micro = (value: string) => (value === "" ? null : toMicro(value));

export const EMPTY_VALUES: AiSettingsValues = { textModel: "", imageModel: "", model3dModel: "", videoModel: "", musicModel: "", speechModel: "", transcriptModel: "", credit: "", cap: "", balanceAlert: "" };

export const toValues = (s: AiSetting): AiSettingsValues => ({
  textModel: s.textModel ?? "",
  imageModel: s.imageModel ?? "",
  model3dModel: s.model3dModel ?? "",
  videoModel: s.videoModel ?? "",
  musicModel: s.musicModel ?? "",
  speechModel: s.speechModel ?? "",
  transcriptModel: s.transcriptModel ?? "",
  credit: text(s.creditMicroUsd),
  cap: text(s.dailyCapMicroUsd),
  balanceAlert: text(s.balanceAlertMicroUsd),
});

export const toRequest = (revision: number, v: AiSettingsValues): SetAiSettingsBody => ({
  revision,
  textModel: v.textModel.trim() === "" ? null : v.textModel.trim(),
  imageModel: v.imageModel.trim() === "" ? null : v.imageModel.trim(),
  model3dModel: v.model3dModel.trim() === "" ? null : v.model3dModel.trim(),
  videoModel: v.videoModel.trim() === "" ? null : v.videoModel.trim(),
  musicModel: v.musicModel.trim() === "" ? null : v.musicModel.trim(),
  speechModel: v.speechModel.trim() === "" ? null : v.speechModel.trim(),
  transcriptModel: v.transcriptModel.trim() === "" ? null : v.transcriptModel.trim(),
  creditMicroUsd: micro(v.credit),
  dailyCapMicroUsd: micro(v.cap),
  balanceAlertMicroUsd: micro(v.balanceAlert),
});

/**
 * What an example reply costs at the model's prices and the credits it uses at the value typed: so
 * staff see what a change means. Null until the prices are read and the credit's value is valid.
 */
export function example(rates: Pick<AiModelRates, "inputMicroUsdPerMTok" | "outputMicroUsdPerMTok"> | null, creditText: string, inputTokens = 2_000, outputTokens = 500) {
  const credit = micro(creditText);
  if (!rates || !credit) return null;
  const cost = Math.ceil((inputTokens * rates.inputMicroUsdPerMTok + outputTokens * rates.outputMicroUsdPerMTok) / 1_000_000);
  return { inputTokens, outputTokens, cost, credits: Math.max(1, Math.ceil(cost / credit)) };
}
