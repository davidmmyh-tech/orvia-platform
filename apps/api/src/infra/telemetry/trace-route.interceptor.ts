import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Request } from "express";
import type { Observable } from "rxjs";
import { nameSpanForRoute } from "./trace-context";

/** The route pattern Express matched for this request, if it matched one. */
export const routeOf = (req: Request): string | undefined => (req.route as { path?: string } | undefined)?.path;

/** Global: gives each request's span its route (trace-context.ts). Does nothing while telemetry is off. */
@Injectable()
export class TraceRouteInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() === "http") {
      const req = context.switchToHttp().getRequest<Request>();
      nameSpanForRoute(req.method, routeOf(req));
    }
    return next.handle();
  }
}
