import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { OrderSpecsDto, SaveSpecDto, SpecDto } from "./catalog.dto";
import { isWritten, type LocalText, MAX_SPECS, textOf, tidyText } from "./catalog-rules";
import { Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { refused, specNotFound } from "./errors";
import { choicesOf, type SpecChoice } from "./spec-rules";

type Db = PrismaService | Prisma.TransactionClient;
const json = (text: LocalText): Prisma.InputJsonObject => ({ ...text });
const select = { id: true, name: true, type: true, choices: true, filterable: true } as const;
const toDto = (row: { id: string; name: unknown; type: SpecDto["type"]; choices: unknown; filterable: boolean }): SpecDto => ({ id: row.id, name: textOf(row.name), type: row.type, choices: choicesOf(row.choices), filterable: row.filterable });

/** A store's specs in their order, for whoever reads or checks a product's values. */
export async function specsOf(db: Db, storeId: string): Promise<SpecDto[]> {
  return (await db.specDefinition.findMany({ where: { storeId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select })).map(toDto);
}

/**
 * A store's specs (docs/features/commerce/catalog.md): the facts its products can state
 * (material, weight), defined once and valued per product. A spec keeps its type for good; only
 * a choice can be something shoppers narrow by. Deleting a spec or a choice deletes no product:
 * a product that stated it simply no longer does.
 */
@Injectable()
export class Specs {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Specs.name);
  }

  async list(workspaceId: string): Promise<SpecDto[]> {
    return specsOf(this.prisma, (await this.catalogs.storeOf(workspaceId)).id);
  }

  async create(workspaceId: string, input: SaveSpecDto, actorId: string): Promise<SpecDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const name = tidyText(input.name);
    if (!isWritten(name)) throw refused([{ field: "name", rule: "required" }]);
    if (!input.type) throw refused([{ field: "type", rule: "required" }]);
    const choices = this.choices(input, input.type, []);
    if (input.filterable && input.type !== "choice") throw refused([{ field: "filterable", rule: "only_a_choice" }]);
    const existing = await this.prisma.specDefinition.findMany({ where: { storeId: store.id }, select: { position: true } });
    if (existing.length >= MAX_SPECS) throw refused([{ field: "name", rule: "too_many" }]);
    const now = this.clock.now();
    const row = await this.prisma.specDefinition.create({
      data: { storeId: store.id, position: Math.max(-1, ...existing.map((spec) => spec.position)) + 1, name: json(name), type: input.type, choices: choices as unknown as Prisma.InputJsonArray, filterable: input.filterable ?? false, createdAt: now, updatedAt: now },
      select,
    });
    this.logger.info({ event: CommerceEvent.specSaved, workspaceId, storeId: store.id, specId: row.id, actorId }, "Spec created");
    return toDto(row);
  }

  async update(workspaceId: string, specId: string, input: SaveSpecDto, actorId: string): Promise<SpecDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const before = await this.prisma.specDefinition.findFirst({ where: { id: specId, storeId: store.id }, select });
    if (!before) throw specNotFound();
    const name = tidyText(input.name, textOf(before.name));
    if (!isWritten(name)) throw refused([{ field: "name", rule: "required" }]);
    if (input.type && input.type !== before.type) throw refused([{ field: "type", rule: "fixed" }]);
    const choices = input.choices ? this.choices(input, before.type, choicesOf(before.choices)) : choicesOf(before.choices);
    const filterable = input.filterable ?? before.filterable;
    if (filterable && before.type !== "choice") throw refused([{ field: "filterable", rule: "only_a_choice" }]);
    const row = await this.prisma.specDefinition.update({ where: { id: specId }, data: { name: json(name), choices: choices as unknown as Prisma.InputJsonArray, filterable, updatedAt: this.clock.now() }, select });
    this.logger.info({ event: CommerceEvent.specSaved, workspaceId, storeId: store.id, specId, actorId }, "Spec saved");
    return toDto(row);
  }

  /** The whole list in a new order: every spec of the store, once. */
  async order(workspaceId: string, input: OrderSpecsDto): Promise<SpecDto[]> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const ids = new Set((await tx.specDefinition.findMany({ where: { storeId: store.id }, select: { id: true } })).map((spec) => spec.id));
      if (ids.size !== input.ids.length || !input.ids.every((id) => ids.has(id))) throw refused([{ field: "ids", rule: "every_spec_once" }]);
      for (const [position, id] of input.ids.entries()) await tx.specDefinition.update({ where: { id }, data: { position } });
    });
    return specsOf(this.prisma, store.id);
  }

  async remove(workspaceId: string, specId: string, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const { count } = await this.prisma.specDefinition.deleteMany({ where: { id: specId, storeId: store.id } });
    if (count === 0) throw specNotFound();
    this.logger.info({ event: CommerceEvent.specDeleted, workspaceId, storeId: store.id, specId, actorId }, "Spec deleted");
  }

  /** A choice spec's choices as they will be: at least one, each with a label; one with an id keeps it, so products keep their value through a rename. */
  private choices(input: SaveSpecDto, type: SpecDto["type"], before: SpecChoice[]): SpecChoice[] {
    if (type !== "choice") {
      if (input.choices && input.choices.length > 0) throw refused([{ field: "choices", rule: "only_a_choice" }]);
      return [];
    }
    const known = new Map(before.map((choice) => [choice.id, choice.label]));
    const problems: Array<{ field: string; rule: string }> = [];
    if (!input.choices || input.choices.length === 0) throw refused([{ field: "choices", rule: "empty" }]);
    const choices = input.choices.map((choice, at) => {
      if (choice.id !== undefined && !known.has(choice.id)) problems.push({ field: `choices.${String(at)}`, rule: "unknown" });
      const label = tidyText(choice.label, choice.id ? known.get(choice.id) : undefined);
      if (!isWritten(label)) problems.push({ field: `choices.${String(at)}.label`, rule: "required" });
      return { id: choice.id ?? randomUUID(), label };
    });
    if (new Set(choices.map((choice) => choice.id)).size !== choices.length) problems.push({ field: "choices", rule: "repeated" });
    if (problems.length > 0) throw refused(problems);
    return choices;
  }
}
