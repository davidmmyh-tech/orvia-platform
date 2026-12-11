import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor, StreamableFile } from "@nestjs/common";
import { map, type Observable } from "rxjs";

/** The body of every successful response that has one. A 204 has no body. */
export type DataEnvelope<T> = { data: T };

/**
 * Global: wraps whatever a handler returns as `{ data }`. Handlers return the bare value
 * and never build the envelope themselves. Nothing to wrap (204, or a handler that wrote
 * the response itself) and files pass through untouched. Errors never come here: the
 * exception filter gives them the ErrorResponse shape.
 */
@Injectable()
export class DataEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") return next.handle();
    return next
      .handle()
      .pipe(map((body: unknown) => (body === undefined || body instanceof StreamableFile ? body : { data: body })));
  }
}
