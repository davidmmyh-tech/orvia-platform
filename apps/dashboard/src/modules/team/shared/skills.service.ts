/** API calls for a workspace's own skills (docs/features/skills.md). */
import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls for a workspace's own skills (skills.md). Hooks and queries call these, never `api` directly. */

export type Skill = components["schemas"]["SkillDto"];
export type Skills = components["schemas"]["SkillsDto"];
export type SkillInput = components["schemas"]["SaveSkillDto"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });

export async function getSkills(workspaceId: string, signal?: AbortSignal): Promise<Skills> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/skills", { ...at(workspaceId), signal }));
}

export async function addSkill(workspaceId: string, body: SkillInput): Promise<Skill> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/skills", { ...at(workspaceId), body }));
}

export async function changeSkill(workspaceId: string, skillId: string, body: SkillInput): Promise<Skill> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/team/skills/{skillId}", { params: { path: { workspaceId, skillId } }, body }));
}

export async function removeSkill(workspaceId: string, skillId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/team/skills/{skillId}", { params: { path: { workspaceId, skillId } } }));
}
