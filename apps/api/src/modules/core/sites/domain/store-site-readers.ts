import { Injectable, type OnModuleInit } from "@nestjs/common";
import { WorkspaceReaders } from "@/modules/core/ai/ai.module";
import { Stores } from "./stores";

/** What the Team chat can read of the store itself (docs/features/ai-and-chat.md, Reading): its address, state, languages and what stands in the way of publishing it. */
@Injectable()
export class StoreSiteReaders implements OnModuleInit {
  constructor(
    private readonly readers: WorkspaceReaders,
    private readonly stores: Stores,
  ) {}

  onModuleInit(): void {
    this.readers.register({
      name: "store",
      about: "the online store: its address, state (draft, published, unavailable, suspended), languages, and what stands in the way of publishing it.",
      read: ({ workspaceId }) => this.stores.forWorkspace(workspaceId),
    });
  }
}
