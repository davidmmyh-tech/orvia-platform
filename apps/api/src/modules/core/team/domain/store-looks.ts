import { Injectable } from "@nestjs/common";

/** Reads the look of a workspace's store: its template's own words (`look`), or null when it has no store. */
export type StoreLookReader = (workspaceId: string) => Promise<string | null>;

/**
 * What a workspace's store looks like, for whoever makes a picture (docs/features/team-roles.md,
 * The store's look): the Designer and the Product designer are told it with every task, so a
 * picture belongs on the store's pages. The store and its template are core/sites', which builds
 * on this module, so it registers the reader here at start; with none, nothing is said.
 */
@Injectable()
export class StoreLooks {
  private reader: StoreLookReader | null = null;

  register(reader: StoreLookReader): void {
    this.reader = reader;
  }

  async of(workspaceId: string): Promise<string | null> {
    return this.reader ? this.reader(workspaceId) : null;
  }
}
