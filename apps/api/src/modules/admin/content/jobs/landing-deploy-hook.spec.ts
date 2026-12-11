import type { AppConfig } from "../../../../config/app-config";
import { DeployHookError, LandingDeployHook } from "./landing-deploy-hook";

const SECRET = "s".repeat(32);
const config = (url?: string) =>
  ({ get: (key: string) => (key === "LANDING_REVALIDATE_URL" ? url : SECRET) }) as unknown as AppConfig;

describe("LandingDeployHook", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  const stubFetch = (impl: () => Promise<Response>) => {
    global.fetch = jest.fn(impl) as typeof fetch;
  };
  const codeOf = async (hook: LandingDeployHook) => (await hook.trigger().catch((error: DeployHookError) => error))?.errorCode;

  it("is not configured without a URL", () => {
    expect(new LandingDeployHook(config()).configured).toBe(false);
    expect(new LandingDeployHook(config("http://landing.test/api/revalidate")).configured).toBe(true);
  });

  it("POSTs to the landing with the shared secret and resolves on 2xx", async () => {
    stubFetch(async () => new Response(null, { status: 200 }));
    await new LandingDeployHook(config("http://landing.test/api/revalidate")).trigger();
    expect(global.fetch).toHaveBeenCalledWith("http://landing.test/api/revalidate", expect.objectContaining({ method: "POST", headers: { "x-revalidate-secret": SECRET } }));
  });

  it("maps failures to stable codes", async () => {
    const hook = new LandingDeployHook(config("http://landing.test/api/revalidate"));
    stubFetch(async () => new Response(null, { status: 503 }));
    expect(await codeOf(hook)).toBe("hook_status_503");
    stubFetch(async () => Promise.reject(Object.assign(new Error("timed out"), { name: "TimeoutError" })));
    expect(await codeOf(hook)).toBe("hook_timeout");
    stubFetch(async () => Promise.reject(new TypeError("fetch failed")));
    expect(await codeOf(hook)).toBe("hook_unreachable");
  });
});
