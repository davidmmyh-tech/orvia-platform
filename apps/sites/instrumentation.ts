/**
 * Runs once when the server starts, before it takes a request: with a setting missing or wrong
 * the server says which and stops, instead of failing for the first visitor. The check itself is
 * in a file only the Node.js server loads (`instrumentation-node.ts`): this one is also compiled
 * for the proxy's runtime, which has no way to stop a process.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkSettings } = await import("./instrumentation-node");
  checkSettings();
}
