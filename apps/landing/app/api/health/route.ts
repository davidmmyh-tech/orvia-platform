/** For the container health check: the server is up. Reads no CMS content, so it works before the first seed. */
export function GET(): Response {
  return Response.json({ status: "ok" });
}
