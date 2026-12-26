import { Injectable, type OnModuleInit } from "@nestjs/common";
import { BusinessDetails } from "@/modules/core/brief/brief.module";
import { StoreChanges } from "./store-changes";

/**
 * A store's pages draw the business's contact from what they keep
 * (docs/features/business-details.md): when the details change the pages are forgotten at once,
 * so an address made private is gone from the store with the save, not when the kept page ends.
 * The row is written in the save's own transaction (store-changes.ts), so an address made private
 * is never left on a kept page by a crash between the two; a send that fails is tried again.
 * Registered with the business's details at start (the brief module knows no store).
 */
@Injectable()
export class StoreContactChanges implements OnModuleInit {
  constructor(
    private readonly details: BusinessDetails,
    private readonly changes: StoreChanges,
  ) {}

  onModuleInit(): void {
    this.details.onSaving(async (tx, workspaceId) => {
      const store = await tx.store.findUnique({ where: { workspaceId }, select: { id: true, slug: true } });
      const owed = store ? await this.changes.write(tx, store.id, { slugs: [store.slug] }) : null;
      return () => this.changes.send([owed]);
    });
  }
}
