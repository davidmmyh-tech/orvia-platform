import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Request } from "express";
import type { Observable } from "rxjs";
import { SHOPPER_SESSION_HEADER } from "@/common/security/internal-key";
import { ShopperAccounts } from "@/modules/core/commerce/commerce.module";

/**
 * Finds the signed-in shopper of a storefront request (docs/features/commerce/shopper-accounts.md),
 * once the guard has resolved the store: the session must be an account of that very store, so a
 * shopper of one store is nobody in another. Other requests pass untouched.
 */
@Injectable()
export class ShopperInterceptor implements NestInterceptor {
  constructor(private readonly accounts: ShopperAccounts) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (context.getType() !== "http") return next.handle();
    const request = context.switchToHttp().getRequest<Request>();
    const scope = request.storefront?.scope;
    if (request.storefront && scope) {
      const token = request.headers[SHOPPER_SESSION_HEADER];
      request.storefront.shopper = await this.accounts.current(scope, typeof token === "string" ? token : undefined);
    }
    return next.handle();
  }
}
