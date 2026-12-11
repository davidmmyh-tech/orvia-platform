import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { MonitoringService } from "../../domain/monitoring.service";
import { UNMATCHED_ROUTE } from "../../domain/request-stats";

/**
 * Times every API request for the monitoring view. A middleware, not an interceptor, so
 * requests refused by a guard (401, 403) and unknown paths (404) count too. Groups by route
 * pattern (never the raw URL, which holds ids), read when the response finishes. Health
 * checks are left out: the uptime check polls them.
 */
@Injectable()
export class RequestTimingMiddleware implements NestMiddleware {
  constructor(private readonly monitoring: MonitoringService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    if (req.originalUrl.startsWith("/health")) return next();

    const started = performance.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const pattern = (req.route as { path?: string } | undefined)?.path;
      this.monitoring.requestFinished({
        method: req.method,
        route: pattern ? `${req.baseUrl}${pattern}` : UNMATCHED_ROUTE,
        status: res.statusCode,
        ms: performance.now() - started,
      });
    };
    this.monitoring.requestStarted();
    res.once("finish", finish);
    // A client that disconnects never gets a finish; count it with the status it had.
    res.once("close", finish);
    next();
  }
}
