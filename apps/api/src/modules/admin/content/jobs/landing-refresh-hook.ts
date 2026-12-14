import { Injectable } from "@nestjs/common";
import { AppConfig } from "../../../../config/app-config";

const HOOK_TIMEOUT_MS = 10_000;

/** Why a call failed, as a stable code for logs and the admin. */
export class RefreshHookError extends Error {
  constructor(readonly errorCode: string) {
    super(`Landing revalidate failed: ${errorCode}`);
  }
}

/**
 * Adapter for the landing's revalidate endpoint: it marks the landing's cached CMS content
 * stale, so the next visit shows what was published. Tests replace it with a fake.
 */
@Injectable()
export class LandingRefreshHook {
  constructor(private readonly config: AppConfig) {}

  /** False when LANDING_REVALIDATE_URL is unset (local): refreshes are skipped. */
  get configured(): boolean {
    return Boolean(this.config.get("LANDING_REVALIDATE_URL"));
  }

  /** Resolves when the landing accepted it. Throws RefreshHookError otherwise. */
  async trigger(): Promise<void> {
    let res: Response;
    try {
      res = await fetch(this.config.get("LANDING_REVALIDATE_URL")!, {
        method: "POST",
        headers: { "x-revalidate-secret": this.config.get("LANDING_REVALIDATE_SECRET")! },
        signal: AbortSignal.timeout(HOOK_TIMEOUT_MS),
      });
    } catch (error) {
      throw new RefreshHookError((error as Error).name === "TimeoutError" ? "hook_timeout" : "hook_unreachable");
    }
    if (!res.ok) throw new RefreshHookError(`hook_status_${res.status}`);
  }
}
