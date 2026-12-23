import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Request } from "express";
import { CART_TOKEN_HEADER, CHAT_TOKEN_HEADER, TOUCH_HEADER } from "@/common/security/internal-key";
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

/** The signed-in shopper of this store, or null for a guest. A session of another store's account is a guest here. */
export const CurrentShopper = createParamDecorator((_: unknown, context: ExecutionContext): { id: string; email: string } | null => context.switchToHttp().getRequest<Request>().storefront?.shopper ?? null);

/** Where the visitor came from, as the sites app's cookie says it: a text the API checks before believing (`TrackedLinks.source`). */
export const TouchOf = createParamDecorator((_: unknown, context: ExecutionContext): string | undefined => {
  const touch = context.switchToHttp().getRequest<Request>().headers[TOUCH_HEADER];
  return typeof touch === "string" ? touch : undefined;
});

/** What opens the shopper's cart: their account's when signed in, else the token in their cart cookie. */
export const CartKeyOf = createParamDecorator((_: unknown, context: ExecutionContext): string | { shopperId: string } | undefined => {
  const request = context.switchToHttp().getRequest<Request>();
  const shopper = request.storefront?.shopper;
  if (shopper) return { shopperId: shopper.id };
  const token = request.headers[CART_TOKEN_HEADER];
  return typeof token === "string" ? token : undefined;
});

/** The token in the shopper's chat cookie, forwarded by the sites app (docs/features/sites/messages.md). */
export const ChatTokenOf = createParamDecorator((_: unknown, context: ExecutionContext): string | undefined => {
  const token = context.switchToHttp().getRequest<Request>().headers[CHAT_TOKEN_HEADER];
  return typeof token === "string" ? token : undefined;
});
