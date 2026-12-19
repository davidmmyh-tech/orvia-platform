/** For the container health check: the server is up. Reads no store and calls no API, so it answers while the API is down. */
export function GET(): Response {
  return Response.json({ status: "ok" });
}
