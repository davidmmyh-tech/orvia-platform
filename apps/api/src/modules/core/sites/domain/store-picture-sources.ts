import { Injectable } from "@nestjs/common";

/**
 * Another module's pictures that a store's pages show (docs/features/sites/pictures.md): the
 * catalog's product pictures today. The module that owns them says which they are; this module
 * never reads its tables.
 */
export interface PictureSource {
  /** Every file a public store's pages show from this source. */
  shown(storeId: string): Promise<string[]>;
  /** Whether the store's pages show this file. */
  shows(storeId: string, fileId: string): Promise<boolean>;
}

/**
 * The sources registered when the app starts. A store's site names its own pictures (its logos
 * and what its settings name); the rest come from here, so the public copies and the one picture
 * route cover everything a store shows and nothing else of the workspace.
 */
@Injectable()
export class StorePictureSources {
  private readonly sources: PictureSource[] = [];

  add(source: PictureSource): void {
    this.sources.push(source);
  }

  async shown(storeId: string): Promise<string[]> {
    return (await Promise.all(this.sources.map((source) => source.shown(storeId)))).flat();
  }

  async shows(storeId: string, fileId: string): Promise<boolean> {
    for (const source of this.sources) if (await source.shows(storeId, fileId)) return true;
    return false;
  }
}
