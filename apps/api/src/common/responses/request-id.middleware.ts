import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

/** A client-sent x-request-id is kept only if it is short and safe to log. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

export const REQUEST_ID_HEADER = "x-request-id";

/** The request's id: the one set by requestIdMiddleware, or a new one if it never ran. */
export function requestIdOf(req: { id?: unknown; headers: Request["headers"] }): string {
  if (typeof req.id === "string" && req.id) return req.id;
  const sent = req.headers[REQUEST_ID_HEADER];
  return typeof sent === "string" && SAFE_REQUEST_ID.test(sent) ? sent : randomUUID();
}

/** The request's id as a handler param, to pass into queued jobs (backend-logging rule 6). */
export const RequestId = createParamDecorator((_data: unknown, context: ExecutionContext): string =>
  requestIdOf(context.switchToHttp().getRequest<Request & { id?: unknown }>()),
);

/**
 * Runs first, before body parsing and routing, so even a request that fails there
 * (malformed JSON, a bad URL) has a requestId in its error body, header and logs.
 */
export function requestIdMiddleware(req: Request & { id?: unknown }, res: Response, next: NextFunction): void {
  const id = requestIdOf(req);
  req.id = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  requestContext.run({ requestId: id }, next);
}

const requestContext = new AsyncLocalStorage<{ requestId: string }>();

/** The id of the request being handled, for code far from the controller (audit events). Undefined in jobs and scripts. */
export function currentRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}
