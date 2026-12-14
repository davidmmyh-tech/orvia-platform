import type { components } from "@orvia/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type AiSettingsState = Schemas["AiSettingsStateDto"];
export type AiSetting = Schemas["AiSettingDto"];
export type SetAiSettingsBody = Schemas["SetAiSettingsDto"];
export type AiBalanceCheck = Schemas["AiBalanceCheckDto"];

/** The AI settings (null until first saved), the provider in use, and the numbers to watch. */
export async function getAiSettings(signal?: AbortSignal): Promise<AiSettingsState> {
  return unwrap(await api.GET("/v1/admin/ai-settings", { signal }));
}

export async function updateAiSettings(body: SetAiSettingsBody): Promise<AiSettingsState> {
  return unwrap(await api.PUT("/v1/admin/ai-settings", { body }));
}

/** Reads the provider's balance now. Answers also when the provider could not be read: `status` says so. */
export async function checkAiBalance(): Promise<AiBalanceCheck> {
  return unwrap(await api.POST("/v1/admin/ai-settings/balance-check"));
}

export const aiSettingsQuery = queryOptions({
  queryKey: ["ai-settings"],
  queryFn: ({ signal }) => getAiSettings(signal),
});
