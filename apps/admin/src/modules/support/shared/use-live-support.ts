import { useQueryClient } from "@tanstack/react-query";
import { useRealtimeEvent } from "@/lib/realtime";
import { SUPPORT_KEY } from "./support-queries";

/** Reads support again when the live connection says a conversation changed, and after any gap (support-chat.md). */
export function useLiveSupport(): void {
  const queryClient = useQueryClient();
  const readAgain = () => void queryClient.invalidateQueries({ queryKey: SUPPORT_KEY });
  useRealtimeEvent("support.changed", readAgain);
  useRealtimeEvent("ready", readAgain);
}
