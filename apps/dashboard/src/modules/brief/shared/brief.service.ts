import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the brief module. Hooks and queries call these, never `api` directly. */

type Schemas = components["schemas"];
export type Brief = Schemas["BriefDto"];
export type BriefProduct = Schemas["BriefProductDto"];
export type BriefProductBody = Schemas["BriefProductInputDto"];
export type BriefDraft = Schemas["BriefDraftDto"];
export type BriefCompletion = Schemas["BriefCompletionDto"];
export type BriefCategory = Schemas["BriefCategory"];
export type BriefSellsVia = Schemas["BriefSellsVia"];
export type BriefLanguage = Schemas["BriefLanguage"];
export type BriefDialect = Schemas["BriefDialect"];
export type BriefTone = Schemas["BriefTone"];
export type BriefEmoji = Schemas["BriefEmoji"];
export type BriefGoal = Schemas["BriefGoal"];
export type BriefSeason = Schemas["BriefSeason"];
export type BriefChannel = Schemas["BriefChannel"];
export type BusinessDetails = Schemas["BusinessDetailsDto"];
export type BusinessDetailsBody = Schemas["SaveBusinessDetailsDto"];

/** The sections saved whole (products are saved one at a time). */
export type SectionBodies = {
  business: Schemas["BriefBusinessDto"];
  audience: Schemas["BriefAudienceDto"];
  voice: Schemas["BriefVoiceDto"];
  goals: Schemas["BriefGoalsDto"];
  channels: Schemas["BriefChannelsDto"];
  rules: Schemas["BriefRulesDto"];
};
export type SavedSection = keyof SectionBodies;
export type BriefSection = keyof BriefCompletion;

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const product = (workspaceId: string, productId: string) => ({
  params: { path: { workspaceId, productId } },
});

/** The business's details as typed (business-details.md): everyone in the workspace reads them. */
export async function getBusinessDetails(workspaceId: string, signal?: AbortSignal): Promise<BusinessDetails> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/business-details", { ...at(workspaceId), signal }));
}

/** Replaces them whole; answers them as saved. The owner and admins only. */
export async function saveBusinessDetails(workspaceId: string, body: BusinessDetailsBody): Promise<BusinessDetails> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/business-details", { ...at(workspaceId), body }));
}

export async function getBrief(workspaceId: string, signal?: AbortSignal): Promise<Brief> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/brief", { ...at(workspaceId), signal }));
}

/** Replaces one section; answers the whole brief. */
export async function saveSection<S extends SavedSection>(
  workspaceId: string,
  section: S,
  body: SectionBodies[S],
): Promise<Brief> {
  const where = at(workspaceId);
  const bodies = body as SectionBodies[SavedSection];
  switch (section as SavedSection) {
    case "business":
      return unwrap(
        await api.PUT("/v1/workspaces/{workspaceId}/brief/business", {
          ...where,
          body: bodies as SectionBodies["business"],
        }),
      );
    case "audience":
      return unwrap(
        await api.PUT("/v1/workspaces/{workspaceId}/brief/audience", {
          ...where,
          body: bodies as SectionBodies["audience"],
        }),
      );
    case "voice":
      return unwrap(
        await api.PUT("/v1/workspaces/{workspaceId}/brief/voice", {
          ...where,
          body: bodies as SectionBodies["voice"],
        }),
      );
    case "goals":
      return unwrap(
        await api.PUT("/v1/workspaces/{workspaceId}/brief/goals", {
          ...where,
          body: bodies as SectionBodies["goals"],
        }),
      );
    case "channels":
      return unwrap(
        await api.PUT("/v1/workspaces/{workspaceId}/brief/channels", {
          ...where,
          body: bodies as SectionBodies["channels"],
        }),
      );
    case "rules":
      return unwrap(
        await api.PUT("/v1/workspaces/{workspaceId}/brief/rules", {
          ...where,
          body: bodies as SectionBodies["rules"],
        }),
      );
  }
}

export async function addProduct(workspaceId: string, body: BriefProductBody): Promise<BriefProduct> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/brief/products", { ...at(workspaceId), body }),
  );
}

export async function updateProduct(
  workspaceId: string,
  productId: string,
  body: BriefProductBody,
): Promise<BriefProduct> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/brief/products/{productId}", {
      ...product(workspaceId, productId),
      body,
    }),
  );
}

export async function removeProduct(workspaceId: string, productId: string): Promise<void> {
  unwrap(
    await api.DELETE("/v1/workspaces/{workspaceId}/brief/products/{productId}", {
      ...product(workspaceId, productId),
    }),
  );
}

/**
 * Fills the brief from the person's own words: what came back whole is saved, the rest is a draft.
 * `replace`: also over what the brief already has. Uses credits.
 */
export async function draftBrief(workspaceId: string, text: string, replace: boolean): Promise<BriefDraft> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/brief/draft", {
      ...at(workspaceId),
      body: { text, replace },
    }),
  );
}
