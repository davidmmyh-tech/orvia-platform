import { ProviderErrorCode, ProviderUnavailable } from "../provider-error";

/**
 * A streamed body's lines, trimmed, empty ones left out. Fails with ProviderUnavailable when
 * nothing arrives for `idleMs`, and with the signal's reason when `signal` aborts.
 */
export async function* streamLines(body: ReadableStream<Uint8Array>, idleMs: number, signal?: AbortSignal): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      signal?.throwIfAborted();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const idle = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ProviderUnavailable(ProviderErrorCode.timeout, { retryable: false })), idleMs);
      });
      let onAbort: (() => void) | undefined;
      const aborted = signal
        ? new Promise<never>((_, reject) => {
            onAbort = () => reject(signal.reason as Error);
            signal.addEventListener("abort", onAbort, { once: true });
          })
        : null;
      const { value, done } = await Promise.race([reader.read(), idle, ...(aborted ? [aborted] : [])]).finally(() => {
        clearTimeout(timer);
        if (onAbort) signal?.removeEventListener("abort", onAbort);
      });
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        if (line) yield line;
      }
    }
    if (buffer.trim()) yield buffer.trim();
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
