import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type AiSettingsState = Schemas["AiSettingsStateDto"];
export type AiSetting = Schemas["AiSettingDto"];
export type SetAiSettingsBody = Schemas["SetAiSettingsDto"];
export type AiBalanceCheck = Schemas["AiBalanceCheckDto"];
export type AiModelRates = Schemas["AiModelRatesDto"];
export type AiRatesRefresh = Schemas["AiRatesRefreshDto"];
export type AiModelOption = Schemas["AiModelOptionDto"];
export type AiMediaState = Schemas["AiMediaStateDto"];
export type AiMediaPrice = Schemas["AiMediaPriceDto"];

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

/** Reads the published prices of the model in use now. Answers also when the provider could not be read: `status` says so. */
export async function refreshAiRates(): Promise<AiRatesRefresh> {
  return unwrap(await api.POST("/v1/admin/ai-settings/rates-refresh"));
}

/** The models the provider offers now, per use case. */
export async function getAiModels(signal?: AbortSignal): Promise<Schemas["AiModelOptionsDto"]> {
  return unwrap(await api.GET("/v1/admin/ai-settings/models", { signal }));
}

/** Read from the provider at each call, so kept a few minutes: the list rarely changes. */
export const aiModelsQuery = queryOptions({
  queryKey: ["ai-settings", "models"],
  queryFn: ({ signal }) => getAiModels(signal),
  staleTime: 5 * 60_000,
});

export const aiSettingsQuery = queryOptions({
  queryKey: ["ai-settings"],
  queryFn: ({ signal }) => getAiSettings(signal),
});
