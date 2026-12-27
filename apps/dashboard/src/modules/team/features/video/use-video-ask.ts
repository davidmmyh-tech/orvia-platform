import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { flagsQuery } from "@/lib/flags";
import { defaultSound, hasEndCard, productScenes, scriptMaxOf, secondsOf, soundOf, type Storyboard, storyboardProblem, type VideoShape } from "../../shared/brief";
import { putOnOptionsQuery } from "../../shared/use-put-on-options";
import type { TaskWork } from "../../shared/task.service";
import { videoOptionsQuery } from "../../shared/use-video-options";
import { askVideo } from "../../shared/video.service";
import { type PlacePlan, plannedBoard, toAskVideo, VIDEO_ASK_DEFAULTS } from "./video-ask.schema";

export { videoOptionsQuery };

/**
 * Asking the Videographer for a video (videos.md, The ask): what a video can be asked with now
 * (how long a clip is, the shapes, how many photos of a product a scene takes), the storyboard the
 * person builds, why it cannot be asked as it is, and sending it. Once asked, the storyboard is
 * empty again, in the same shape. `startShape` is the shape chosen when the form opens (the one
 * that suits the place it is asked from), `startLoop` whether it opens as a loop (a place on a
 * store that plays it over and over, which also opens it with no music: it plays muted there).
 * With a `plan` (a store template's own, for the place) it opens as that plan's storyboard.
 * A script longer than the video can hold is said before sending (the API's `scriptMax`). No markup.
 */
export function useVideoAsk(workspaceId: string, onAsked: (asked: TaskWork) => void, startShape: VideoShape = VIDEO_ASK_DEFAULTS.shape, startLoop = false, plan?: PlacePlan) {
  const queryClient = useQueryClient();
  const options = useQuery(videoOptionsQuery(workspaceId));
  // A video that loops starts with no logo: the page it plays in shows it.
  const opened = (shape: VideoShape): Storyboard => (plan ? plannedBoard(plan) : { ...VIDEO_ASK_DEFAULTS, shape, loop: startLoop, sound: defaultSound(startLoop), on: { logo: !startLoop } });
  const [board, setBoard] = useState<Storyboard>(() => opened(startShape));
  /** How long an end card adds, by the API's own number; nothing while that is not known. */
  const endSeconds = (useQuery(putOnOptionsQuery(workspaceId)).data?.endSeconds ?? 0) * (hasEndCard(board) ? 1 : 0);
  const [problem, setProblem] = useState<ReturnType<typeof storyboardProblem> | "script">(null);
  const shapes = options.data?.shapes ?? [];
  /** The shape the video is asked in: the one chosen while it is offered, else the first offered (the default). */
  const shape = shapes.find((each) => each.id === board.shape)?.id ?? shapes[0]?.id ?? board.shape;
  const product = options.data?.product;
  const products = productScenes(board);

  const ask = useMutation({
    mutationFn: (asked: Storyboard) => askVideo(workspaceId, toAskVideo({ ...asked, shape })),
    onSuccess: (asked) => {
      void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "team"] });
      setBoard(opened(shape));
      onAsked(asked);
    },
    onError: (error) => {
      // Switched off since the page read it: the notice takes the form's place.
      if (error instanceof ApiError && (error.errorCode === "ai_video_closed" || error.errorCode === "ai_media_closed")) void queryClient.invalidateQueries({ queryKey: flagsQuery.queryKey });
    },
  });

  return {
    options,
    board: { ...board, shape },
    setBoard: (next: Storyboard) => {
      setBoard(next);
      setProblem(null);
      ask.reset();
    },
    /** False while what the storyboard needs cannot be made now (a product scene also needs pictures made); with videos switched on an ask is still taken, and waits. */
    available: ((options.data?.available ?? true) && (products === 0 || (product?.available ?? true))),
    shapes,
    /** The most photos of the product a scene takes with the image model in use. */
    photosMax: product?.maxPhotos || undefined,
    /** How long the video will be with the scenes chosen, in seconds: a clip per scene, and its end card when it has one. */
    seconds: board.scroll ? (secondsOf(board, options.data) ?? 0) : (board.scenes.length - products) * (options.data?.secondsPerPicture ?? 0) + products * (product?.secondsPerScene ?? 0) + (board.scenes.length > 0 ? endSeconds : 0),
    secondsPerScene: options.data?.secondsPerPicture ?? 0,
    /** Why the storyboard cannot be asked as it is, once the person tried. */
    problem,
    /** The ask the API refused, to say why. */
    error: ask.error,
    submit: () => {
      const { voice } = soundOf(board);
      const tooLong = voice.on && options.data !== undefined && (voice.script?.trim().length ?? 0) > scriptMaxOf(secondsOf(board, options.data, endSeconds), options.data.sound.voice);
      const found = storyboardProblem(board) ?? (tooLong ? "script" : null);
      setProblem(found);
      if (!found) ask.mutate(board);
    },
    asking: ask.isPending,
  };
}
