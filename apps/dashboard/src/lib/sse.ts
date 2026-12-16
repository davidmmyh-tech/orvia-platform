/**
 * Reads a response of server-sent events as the API writes them (`event: <name>`, then
 * `data: <JSON>`, then a blank line): each event is handed to `onEvent` as it arrives. Used where
 * the team's writing is shown while it is written (the campaign chat's reply, a role's answer).
 */
export async function readEvents(response: Response, onEvent: (event: string, data: unknown) => void): Promise<void> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.+)$/m.exec(block)?.[1];
      if (event && data) onEvent(event, JSON.parse(data));
    }
  }
}
