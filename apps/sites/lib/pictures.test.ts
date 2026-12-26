import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const callApi = vi.fn<(path: string, call: object) => Promise<Response>>();
vi.mock("./storefront-api", () => ({ callApi }));
const { serveVideo } = await import("./pictures");

const STORE = "00000000-0000-4000-8000-0000000000c1";
const FILE = "00000000-0000-4000-8000-0000000000a1";
const KEEP = "public, max-age=86400";

/** docs/features/sites/pictures.md, "Videos" */
describe("a store's video through the API", () => {
  beforeEach(() => callApi.mockReset());

  it("passes the player's Range on and the API's answer back: the whole video, or the part asked for", async () => {
    callApi.mockResolvedValueOnce(new Response("0123456789", { status: 200, headers: { "content-type": "video/mp4", "content-length": "10" } }));
    const whole = await serveVideo(STORE, FILE, null, KEEP);
    expect(callApi).toHaveBeenLastCalledWith(`/store/videos/${FILE}`, { storeId: STORE, range: null, stream: true });
    expect(whole.status).toBe(200);
    expect(Object.fromEntries(whole.headers)).toMatchObject({ "content-type": "video/mp4", "content-length": "10", "accept-ranges": "bytes", "cache-control": KEEP, "x-content-type-options": "nosniff" });
    expect(await whole.text()).toBe("0123456789");

    callApi.mockResolvedValueOnce(new Response("2345", { status: 206, headers: { "content-type": "video/mp4", "content-length": "4", "content-range": "bytes 2-5/10" } }));
    const part = await serveVideo(STORE, FILE, "bytes=2-5", KEEP);
    expect(callApi).toHaveBeenLastCalledWith(`/store/videos/${FILE}`, { storeId: STORE, range: "bytes=2-5", stream: true });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(await part.text()).toBe("2345");
  });

  it("answers a part that is not in the video as the API did, kept by nobody", async () => {
    callApi.mockResolvedValueOnce(new Response("{}", { status: 416, headers: { "content-range": "bytes */10" } }));
    const past = await serveVideo(STORE, FILE, "bytes=10-", KEEP);
    expect(past.status).toBe(416);
    expect(past.headers.get("content-range")).toBe("bytes */10");
    expect(past.headers.get("cache-control")).toBe("no-store");
    expect(await past.text()).toBe("");
  });

  it("asks nothing for a host that is no store or an id that is none, and says so when the API cannot be reached", async () => {
    expect((await serveVideo(null, FILE, null, KEEP)).status).toBe(404);
    expect((await serveVideo(STORE, "../site", null, KEEP)).status).toBe(404);
    expect(callApi).not.toHaveBeenCalled();
    callApi.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect((await serveVideo(STORE, FILE, null, KEEP)).status).toBe(404);
    callApi.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    expect((await serveVideo(STORE, FILE, null, KEEP)).status).toBe(503);
    callApi.mockRejectedValueOnce(new Error("no answer"));
    const down = await serveVideo(STORE, FILE, null, KEEP);
    expect(down.status).toBe(503);
    expect(down.headers.get("cache-control")).toBe("no-store");
  });
});
