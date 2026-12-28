import { useEffect, useState } from "react";

/** How long a message that came while the chat is open may go with nothing answering it: its reply is asked for a moment after it is saved, maybe by another person's page. */
const GRACE_MS = 3_000;

/**
 * Whether the chat's last message was left without a reply (ai-and-chat.md, A reply goes on).
 * `left` is that message while it is a person's and nothing answers it; undefined while the chat
 * is not read yet. Said at once when the chat was opened like that, and when what was asked here
 * failed (`failed`); otherwise after a moment. Told by time passing here, never by the device's
 * clock, which may be wrong. No markup.
 */
export function useUnanswered(left: string | null | undefined, failed: boolean): boolean {
  const [opened, setOpened] = useState<string | null | undefined>(undefined);
  const [waited, setWaited] = useState<string | null>(null);
  if (opened === undefined && left !== undefined) setOpened(left);
  useEffect(() => {
    if (!left) return;
    const timer = setTimeout(() => setWaited(left), GRACE_MS);
    return () => clearTimeout(timer);
  }, [left]);
  return !!left && (failed || left === opened || left === waited);
}
