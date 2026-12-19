import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { INTERNAL_KEY_HEADER, keyMatches, SHOPPER_IP_HEADER, shopperIpOf, STORE_ID_HEADER } from "@/common/security/internal-key";
import { isStorefrontPath } from "@/common/security/route-groups";
import { AppConfig } from "@/config/app-config";
import { Stores } from "@/modules/core/sites/sites.module";
import { StorefrontAccessEvent } from "./access.events";
import { WITHOUT_STORE } from "./decorators";
import "./storefront-request";

/**
 * Global guard: every route under /v1/storefront needs the internal key, and a store that exists
 * unless it is @WithoutStore(). Only the sites app has the key, so the store id and the shopper's
 * address it forwards are believed; without the key neither header is read. With no key set,
 * every storefront route is refused. Every other route belongs to the staff or customer guard.
 */
@Injectable()
export class StorefrontGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfig,
    private readonly stores: Stores,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorefrontGuard.name);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const req = context.switchToHttp().getRequest<Request>();
    if (!isStorefrontPath(req.originalUrl)) return true;

    const valid = [this.config.get("STOREFRONT_INTERNAL_KEY"), this.config.get("STOREFRONT_INTERNAL_KEY_PREVIOUS")];
    if (!keyMatches(req.get(INTERNAL_KEY_HEADER), valid)) {
      this.logger.warn({ event: StorefrontAccessEvent.keyRefused, hasKey: Boolean(req.get(INTERNAL_KEY_HEADER)) }, "Storefront call refused: missing or wrong internal key");
      throw new AppException(ErrorCode.unauthorized, HttpStatus.UNAUTHORIZED, "Internal key required");
    }

    const shopperIp = shopperIpOf(req.get(SHOPPER_IP_HEADER));
    if (this.reflector.getAllAndOverride<boolean>(WITHOUT_STORE, [context.getHandler(), context.getClass()])) {
      req.storefront = { scope: null, shopperIp };
      return true;
    }
    const scope = await this.stores.scope(req.get(STORE_ID_HEADER));
    if (!scope) throw new AppException(ErrorCode.store_not_found, HttpStatus.NOT_FOUND, "Store not found");
    req.storefront = { scope, shopperIp };
    return true;
  }
}
