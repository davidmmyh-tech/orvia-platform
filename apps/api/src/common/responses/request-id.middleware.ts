import { randomUUID } from "node:crypto";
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

/**
 * Runs first, before body parsing and routing, so even a request that fails there
 * (malformed JSON, a bad URL) has a requestId in its error body, header and logs.
 */
export function requestIdMiddleware(req: Request & { id?: unknown }, res: Response, next: NextFunction): void {
  const id = requestIdOf(req);
  req.id = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
}
