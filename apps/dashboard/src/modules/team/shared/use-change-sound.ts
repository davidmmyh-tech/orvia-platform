import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { scriptMaxOf, secondsOf, soundOf, soundToSend, type Storyboard, type VideoSound } from "./brief";
import { useVideoOptions } from "./use-video-options";
import { changeVideoSound } from "./video.service";

/**
 * Changing the sound of a video in review (videos.md, Sound): the sound as its storyboard has it,
 * edited, and sent to be made again on the video as it is. What can be made now is read with it
 * (the voices, how long a script may be); a script longer than the video holds is not sent. After
 * it is sent, everything that shows the team's work in the workspace is read again. No markup.
 */
export function useChangeSound(workspaceId: string, taskId: string, board: Storyboard, onSent: () => void) {
  const queryClient = useQueryClient();
  const options = useVideoOptions(workspaceId);
  const [sound, setSound] = useState<VideoSound>(() => soundOf(board));
  const seconds = secondsOf(board, options);
  const change = useMutation({
    mutationFn: (next: VideoSound) => changeVideoSound(workspaceId, taskId, soundToSend({ loop: board.loop, sound: next })),
    onSuccess: onSent,
    onSettled: () => {
      for (const part of ["team", "campaigns"]) void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, part] });
    },
  });
  const tooLong = sound.voice.on && options !== undefined && (sound.voice.script?.trim().length ?? 0) > scriptMaxOf(seconds, options.sound.voice);
  return {
    options,
    sound,
    setSound: (next: VideoSound) => {
      setSound(next);
      change.reset();
    },
    seconds,
    submit: () => {
      if (!tooLong) change.mutate(sound);
    },
    sending: change.isPending,
    /** The change the API refused, to say why. */
    error: change.error,
  };
}
