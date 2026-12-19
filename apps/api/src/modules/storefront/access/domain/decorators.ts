import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Request } from "express";
import type { StoreScope } from "@/modules/core/sites/sites.module";

export const WITHOUT_STORE = "orvistra:storefront:without-store";

/**
 * Marks a storefront route that is called before a store is known: finding the store a host
 * belongs to. Every other storefront route is refused without a store that exists.
 */
export const WithoutStore = () => SetMetadata(WITHOUT_STORE, true);

/** The store the request acts for, as the guard resolved it. Never read a store id from anywhere else. */
export const CurrentStore = createParamDecorator((_: unknown, context: ExecutionContext): StoreScope => {
  const scope = context.switchToHttp().getRequest<Request>().storefront?.scope;
  if (!scope) throw new Error("@CurrentStore() used on a route marked @WithoutStore()");
  return scope;
});
