import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PutOn } from "@/modules/core/team/team.module";
import { StoreOrderNumbers } from "./store-order-numbers";
import { Stores } from "./stores";

/**
 * What the store itself gives to be written on a picture or a video (docs/features/ai-media.md,
 * What goes on): its address while it is public (the one `Stores` answers, from `StoreAddresses`;
 * a draft's address leads nowhere, so it is none), and the number it takes orders on (its own,
 * else the business's WhatsApp: `StoreOrderNumbers`).
 * Registered with the team at start.
 */
@Injectable()
export class SiteOnFacts implements OnModuleInit {
  constructor(
    private readonly stores: Stores,
    private readonly orderNumbers: StoreOrderNumbers,
    private readonly putOn: PutOn,
  ) {}

  onModuleInit(): void {
    this.putOn.registerStore(async (workspaceId) => {
      // A workspace with no website has no store to speak of.
      const store = await this.stores.forWorkspace(workspaceId).catch(() => null);
      return { address: store?.state === "published" ? store.url : null, whatsapp: store ? await this.orderNumbers.of({ workspaceId }) : null };
    });
  }
}
