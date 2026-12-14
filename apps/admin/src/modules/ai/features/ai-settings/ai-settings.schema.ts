import { z } from "zod";
import type { AiSetting, SetAiSettingsBody } from "../../shared/ai.service";

/**
 * The AI settings (ai-and-chat.md, Cost), typed in US dollars and sent in millionths of a dollar.
 * Empty leaves an amount unset: AI actions stay refused until the three prices and the daily cap
 * are set. Pure.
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

export const aiSettingsSchema = z.object({
  input: dollars(0),
  output: dollars(0),
  credit: dollars(1),
  cap: dollars(1),
  balanceAlert: dollars(1),
});
export type AiSettingsValues = z.infer<typeof aiSettingsSchema>;

const text = (micro: number | null) => (micro === null ? "" : usdText(micro));
const micro = (value: string) => (value === "" ? null : toMicro(value));

export const EMPTY_VALUES: AiSettingsValues = { input: "", output: "", credit: "", cap: "", balanceAlert: "" };

export const toValues = (s: AiSetting): AiSettingsValues => ({
  input: text(s.inputMicroUsdPerMTok),
  output: text(s.outputMicroUsdPerMTok),
  credit: text(s.creditMicroUsd),
  cap: text(s.dailyCapMicroUsd),
  balanceAlert: text(s.balanceAlertMicroUsd),
});

export const toRequest = (revision: number, v: AiSettingsValues): SetAiSettingsBody => ({
  revision,
  inputMicroUsdPerMTok: micro(v.input),
  outputMicroUsdPerMTok: micro(v.output),
  creditMicroUsd: micro(v.credit),
  dailyCapMicroUsd: micro(v.cap),
  balanceAlertMicroUsd: micro(v.balanceAlert),
});

/**
 * What an example reply costs and the credits it uses, at these values: so staff see what a
 * change means. Null until all three are valid.
 */
export function example(v: Pick<AiSettingsValues, "input" | "output" | "credit">, inputTokens = 2_000, outputTokens = 500) {
  const [input, output, credit] = [micro(v.input), micro(v.output), micro(v.credit)];
  if (input === null || output === null || !credit) return null;
  const cost = Math.ceil((inputTokens * input + outputTokens * output) / 1_000_000);
  return { inputTokens, outputTokens, cost, credits: Math.max(1, Math.ceil(cost / credit)) };
}
