import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";
import type { TaskWork } from "./task.service";

/** API calls for asking the Videographer (videos.md): what a video can be asked with now, and the ask itself. */

export type VideoOptions = components["schemas"]["VideoOptionsDto"];
export type VideoShape = components["schemas"]["VideoShape"];
export type AskVideo = components["schemas"]["AskVideoDto"];

export async function getVideoOptions(workspaceId: string, signal?: AbortSignal): Promise<VideoOptions> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/video-work/options", { params: { path: { workspaceId } }, signal }));
}

/** Queues the video its storyboard describes: a clip per scene, in the order given, each a picture brought to life or the product in a setting. */
export async function askVideo(workspaceId: string, ask: AskVideo): Promise<TaskWork> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/video-work", { params: { path: { workspaceId } }, body: ask }));
}

export type VideoSound = components["schemas"]["VideoSoundDto"];

/** Makes the sound of a video in review again, on the video as it is: its clips are kept, and only the sound uses credits. */
export async function changeVideoSound(workspaceId: string, taskId: string, sound: VideoSound): Promise<TaskWork> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/video-work/{taskId}/sound", { params: { path: { workspaceId, taskId } }, body: { sound } }));
}
