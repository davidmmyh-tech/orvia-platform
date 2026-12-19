import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Request } from "express";
import { concatMap, type Observable } from "rxjs";
import { StoreCatalog } from "@/modules/core/commerce/commerce.module";

/**
 * After any change the dashboard makes to a workspace's catalog, a public store's pages follow
 * (docs/features/commerce/storefront-catalog.md). One place for every catalog route: a route that
 * is not a read and did not fail tells the catalog its workspace changed. What the change means
 * for the store's pages is the catalog's own rule (`StoreCatalog.changed`), not decided here.
 */
@Injectable()
export class CatalogChangedInterceptor implements NestInterceptor {
  constructor(private readonly catalog: StoreCatalog) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.method === "GET") return next.handle();
    const workspaceId = req.params.workspaceId;
    // Waited for: it is one read, and what it starts (the call to the sites app, the worker's job) is not.
    return next.handle().pipe(
      concatMap(async (answer: unknown) => {
        if (typeof workspaceId === "string") await this.catalog.changed(workspaceId);
        return answer;
      }),
    );
  }
}
