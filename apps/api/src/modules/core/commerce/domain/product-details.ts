import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { picturesInRichText, readRichText, type RichText } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Files } from "@/modules/core/files/files.module";
import type { ProductDto, SaveBuyerFieldsDto, SaveSectionsDto, SaveSpecValuesDto } from "./catalog.dto";
import { BUYER_ANSWER_DEFAULT, CATALOG_LANGUAGES, type CatalogLanguage, isWritten, type LocalText, textOf, tidyText } from "./catalog-rules";
import { Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { productArchived, refused } from "./errors";
import { documentsOf } from "./product-view";
import { Products } from "./products";
import { checkSpecValues } from "./spec-rules";
import { specsOf } from "./specs";

const json = (text: LocalText): Prisma.InputJsonObject => ({ ...text });
type Documents = Record<CatalogLanguage, RichText | null>;


/**
 * What a product says beyond its variants (docs/features/commerce/catalog.md): its values for
 * the store's specs, what it asks the shopper, and its formatted sections. Each is saved as a
 * whole list, in the merchant's order; an item with an id is the one the product had.
 */
@Injectable()
export class ProductDetails {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly products: Products,
    private readonly files: Files,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProductDetails.name);
  }

  async saveSpecValues(workspaceId: string, productId: string, input: SaveSpecValuesDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const product = await this.products.locked(tx, store, productId);
      if (product.archivedAt) throw productArchived();
      const checked = checkSpecValues(await specsOf(tx, store.id), input.specs);
      if ("problems" in checked) throw refused(checked.problems);
      await tx.product.update({ where: { id: productId }, data: { specs: checked.stored as Prisma.InputJsonObject, updatedAt: this.clock.now() } });
    });
    this.logger.info({ event: CommerceEvent.productSaved, workspaceId, storeId: store.id, productId, actorId, part: "specs" }, "Product specs saved");
    return this.products.read(store, productId);
  }

  async saveBuyerFields(workspaceId: string, productId: string, input: SaveBuyerFieldsDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const product = await this.products.locked(tx, store, productId);
      if (product.archivedAt) throw productArchived();
      const before = new Map((await tx.productBuyerField.findMany({ where: { productId }, select: { id: true, label: true, required: true, maxLength: true } })).map((field) => [field.id, field]));
      const problems: Array<{ field: string; rule: string }> = [];
      const rows = input.fields.map((field, position) => {
        const was = field.id ? before.get(field.id) : undefined;
        if (field.id && !was) problems.push({ field: `fields.${String(position)}`, rule: "unknown" });
        const label = tidyText(field.label, was ? textOf(was.label) : undefined);
        if (!isWritten(label)) problems.push({ field: `fields.${String(position)}.label`, rule: "required" });
        return { id: field.id ?? randomUUID(), productId, position, label: json(label), required: field.required ?? was?.required ?? false, maxLength: field.maxLength ?? was?.maxLength ?? BUYER_ANSWER_DEFAULT };
      });
      if (new Set(rows.map((row) => row.id)).size !== rows.length) problems.push({ field: "fields", rule: "repeated" });
      if (problems.length > 0) throw refused(problems);
      await tx.productBuyerField.deleteMany({ where: { productId } });
      await tx.productBuyerField.createMany({ data: rows });
      await tx.product.update({ where: { id: productId }, data: { updatedAt: this.clock.now() } });
    });
    this.logger.info({ event: CommerceEvent.productSaved, workspaceId, storeId: store.id, productId, actorId, part: "buyer_fields" }, "Product buyer fields saved");
    return this.products.read(store, productId);
  }

  /**
   * The product's formatted sections. Each document is read by `readRichText` and stored as that
   * reading gave it back, so nothing the format does not name is ever kept; a picture in one is a
   * ready picture of this workspace. A language left out keeps its document; null clears it.
   */
  async saveSections(workspaceId: string, productId: string, input: SaveSectionsDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const problems: Array<{ field: string; rule: string }> = [];
    const read = input.sections.map((section, at) => {
      const documents: Partial<Documents> = {};
      for (const language of CATALOG_LANGUAGES) {
        const sent = section.content?.[language];
        if (sent === undefined) continue;
        if (sent === null) documents[language] = null;
        else {
          const result = readRichText(sent);
          if ("rule" in result) problems.push({ field: `sections.${String(at)}.content.${language}`, rule: result.rule });
          else documents[language] = result.doc;
        }
      }
      return documents;
    });
    if (problems.length > 0) throw refused(problems);
    const named = read.map((documents) => CATALOG_LANGUAGES.flatMap((language) => (documents[language] ? picturesInRichText(documents[language]) : [])));
    const ready = await this.files.picturesAmong(workspaceId, [...new Set(named.flat())]);
    const notPictures = named.flatMap((ids, at) => (ids.every((id) => ready.has(id)) ? [] : [{ field: `sections.${String(at)}.content`, rule: "not_a_picture" }]));
    if (notPictures.length > 0) throw refused(notPictures);
    await this.files.keepAmong(workspaceId, [...ready], actorId);

    await this.prisma.$transaction(async (tx) => {
      const product = await this.products.locked(tx, store, productId);
      if (product.archivedAt) throw productArchived();
      const before = new Map((await tx.productSection.findMany({ where: { productId }, select: { id: true, title: true, content: true } })).map((section) => [section.id, section]));
      const refusedHere: Array<{ field: string; rule: string }> = [];
      const rows = input.sections.map((section, position) => {
        const was = section.id ? before.get(section.id) : undefined;
        if (section.id && !was) refusedHere.push({ field: `sections.${String(position)}`, rule: "unknown" });
        const kept = documentsOf(was?.content);
        const content = Object.fromEntries(CATALOG_LANGUAGES.map((language) => [language, read[position]![language] === undefined ? kept[language] : read[position]![language]]));
        return { id: section.id ?? randomUUID(), productId, position, title: json(tidyText(section.title, was ? textOf(was.title) : undefined)), content: content as Prisma.InputJsonObject };
      });
      if (new Set(rows.map((row) => row.id)).size !== rows.length) refusedHere.push({ field: "sections", rule: "repeated" });
      if (refusedHere.length > 0) throw refused(refusedHere);
      await tx.productSection.deleteMany({ where: { productId } });
      await tx.productSection.createMany({ data: rows });
      await tx.product.update({ where: { id: productId }, data: { updatedAt: this.clock.now() } });
    });
    this.logger.info({ event: CommerceEvent.productSaved, workspaceId, storeId: store.id, productId, actorId, part: "sections" }, "Product sections saved");
    return this.products.read(store, productId);
  }
}
