import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { BrandKits } from "@/modules/core/brand/brand.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { compileBrief } from "./brief-compiler";
import { BusinessDetails } from "./business-details";
import {
  audienceProblems,
  BRIEF_CAPS,
  type BriefAudience,
  type BriefBusiness,
  type BriefChannels,
  type BriefGoals,
  type BriefProductFacts,
  type BriefRules,
  type BriefSection,
  type BriefSections,
  type BriefVoice,
  brandNameOf,
  clean,
  cleanList,
  completion,
  type FieldProblem,
  isLink,
  isReady,
} from "./brief-rules";
import type { BriefAudienceDto, BriefBusinessDto, BriefChannelsDto, BriefDto, BriefGoalsDto, BriefProductDto, BriefProductInputDto, BriefRulesDto, BriefVoiceDto } from "./brief.dto";
import type { BriefFill, FillSection } from "./brief-draft-rules";
import { FILL_SECTIONS } from "./brief-draft-rules";
import { BriefEvent } from "./brief.events";

const invalid = (problems: FieldProblem[]) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", problems);
const closed = () => new AppException(ErrorCode.brief_closed, HttpStatus.FORBIDDEN, "Workspace preparation is off (flag workspace_brief)");
const noProduct = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such product in this workspace's brief");
const tooMany = () => new AppException(ErrorCode.brief_products_full, HttpStatus.CONFLICT, `A brief holds at most ${BRIEF_CAPS.products} products`);
export const briefIncomplete = () => new AppException(ErrorCode.brief_incomplete, HttpStatus.CONFLICT, "The workspace's brief is not complete");

const productSelect = { id: true, name: true, description: true, difference: true, priceRange: true, link: true, isKey: true } as const;
type SectionColumn = Exclude<BriefSection, "products">;
type Db = Prisma.TransactionClient;

/** A text that must hold something once cleaned. */
function required(field: string, value: string, problems: FieldProblem[]): string {
  const cleaned = clean(value);
  if (!cleaned) problems.push({ field, rule: "isNotEmpty" });
  return cleaned ?? "";
}

/**
 * The workspace brief (docs/features/workspace-brief.md): one per workspace, saved a section at a
 * time, and compiled into the block every agent call starts with. Who may call what is the
 * controllers' job; brief text is never logged.
 */
@Injectable()
export class Briefs {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly brands: BrandKits,
    private readonly details: BusinessDetails,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Briefs.name);
  }

  /** The kill switch for the preparation screen: off, its routes answer `brief_closed`. Saved briefs stay and are still used. */
  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("workspace_brief"))) throw closed();
  }

  async get(workspaceId: string): Promise<Omit<BriefDto, "canEdit" | "draft">> {
    const [{ sections, products, updatedAt }, workspaceName] = await Promise.all([this.load(this.prisma, workspaceId), this.workspaceName(workspaceId)]);
    const done = completion(sections, products.length);
    return { ...sections, products, brandName: brandNameOf(sections.business, workspaceName), done, ready: isReady(done), updatedAt };
  }

  /** Whether the required sections are done, so the team can work. */
  async ready(workspaceId: string): Promise<boolean> {
    const { sections, products } = await this.load(this.prisma, workspaceId);
    return isReady(completion(sections, products.length));
  }

  /** The block that goes first in an agent call. Refused with `brief_incomplete` until the required sections are done. */
  async compiled(workspaceId: string): Promise<string> {
    const [{ sections, products }, brand, workspaceName, contact] = await Promise.all([this.load(this.prisma, workspaceId), this.brands.facts(workspaceId), this.workspaceName(workspaceId), this.details.public(workspaceId)]);
    if (!isReady(completion(sections, products.length))) throw briefIncomplete();
    return compileBrief(sections, products, brand, brandNameOf(sections.business, workspaceName), contact);
  }

  private async workspaceName(workspaceId: string): Promise<string> {
    return (await this.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { name: true } })).name;
  }

  saveBusiness(workspaceId: string, userId: string, input: BriefBusinessDto): Promise<void> {
    const problems: FieldProblem[] = [];
    const value: BriefBusiness = {
      name: clean(input.name),
      offer: required("offer", input.offer, problems),
      category: input.category,
      sellsVia: input.sellsVia,
      customersIn: required("customersIn", input.customersIn, problems),
      sendTo: clean(input.sendTo),
    };
    return this.saveSection(workspaceId, userId, "business", value, problems);
  }

  /**
   * Sets where campaigns send people to the workspace's store (docs/features/sites/seo.md), or
   * clears it (`to` null). `onlyFrom` given: only while the link is still that address, so one the
   * person typed since is left alone. A brief with no business section yet has nowhere to keep
   * it: nothing is written, and the store's address is offered when the section is. Says whether
   * anything changed.
   */
  async sendPeopleTo(workspaceId: string, to: string | null, onlyFrom: string | undefined, actorId: string | null): Promise<boolean> {
    if (to !== null && to.length > BRIEF_CAPS.sendTo) return false;
    return this.prisma.$transaction(async (tx) => {
      // Under a lock: a save of the section at the same moment does not lose this, nor this that.
      await tx.$queryRaw`SELECT 1 FROM workspace_briefs WHERE workspace_id = ${workspaceId}::uuid FOR UPDATE`;
      const brief = await tx.workspaceBrief.findUnique({ where: { workspaceId }, select: { business: true } });
      const business = (brief?.business ?? null) as BriefBusiness | null;
      if (!business) return false;
      const now = business.sendTo ?? null;
      if (now === to || (onlyFrom !== undefined && now !== onlyFrom)) return false;
      await tx.workspaceBrief.update({ where: { workspaceId }, data: { business: { ...business, sendTo: to } as Prisma.InputJsonValue, updatedAt: this.clock.now(), updatedById: actorId } });
      return true;
    });
  }

  saveAudience(workspaceId: string, userId: string, input: BriefAudienceDto): Promise<void> {
    const problems: FieldProblem[] = [];
    const value: BriefAudience = { who: required("who", input.who, problems), why: required("why", input.why, problems), language: input.language, dialect: input.dialect ?? null };
    return this.saveSection(workspaceId, userId, "audience", value, [...problems, ...audienceProblems(value)]);
  }

  saveVoice(workspaceId: string, userId: string, input: BriefVoiceDto): Promise<void> {
    const value: BriefVoice = { tones: input.tones, wordsToUse: cleanList(input.wordsToUse), wordsToAvoid: cleanList(input.wordsToAvoid), emoji: input.emoji, sample: clean(input.sample) };
    return this.saveSection(workspaceId, userId, "voice", value, []);
  }

  saveGoals(workspaceId: string, userId: string, input: BriefGoalsDto): Promise<void> {
    const value: BriefGoals = { mainGoal: input.mainGoal, seasons: input.seasons, ownDates: clean(input.ownDates) };
    return this.saveSection(workspaceId, userId, "goals", value, []);
  }

  saveChannels(workspaceId: string, userId: string, input: BriefChannelsDto): Promise<void> {
    const problems: FieldProblem[] = [];
    const seen = new Set<string>();
    const items = input.items.map((item, index) => {
      // Each channel once; several "other" channels are fine.
      if (item.channel !== "other" && seen.has(item.channel)) problems.push({ field: `items.${index}.channel`, rule: "repeated" });
      seen.add(item.channel);
      return { channel: item.channel, handle: required(`items.${index}.handle`, item.handle, problems) };
    });
    const value: BriefChannels = { items };
    return this.saveSection(workspaceId, userId, "channels", value, problems);
  }

  saveRules(workspaceId: string, userId: string, input: BriefRulesDto): Promise<void> {
    const value: BriefRules = { neverSay: cleanList(input.neverSay), competitors: clean(input.competitors), difference: clean(input.difference) };
    return this.saveSection(workspaceId, userId, "rules", value, []);
  }

  /**
   * Saves what the shortcut drafted whole (`fillFrom`), only where the brief is still empty: a
   * section nobody saved yet, and the products when there is none. What a person wrote is never
   * replaced, unless `replace` (the person fills again): then a whole section takes the place of the
   * saved one, keeping what a description never gives. Says which sections were filled and whether
   * the products were added.
   */
  async fill(workspaceId: string, userId: string, fill: BriefFill, replace = false): Promise<{ sections: FillSection[]; products: number }> {
    if (fill.products.length === 0 && FILL_SECTIONS.every((section) => fill[section] === null)) return { sections: [], products: 0 };
    const now = this.clock.now();
    const filled = await this.prisma.$transaction(async (tx) => {
      // Both locks the saves take: a section or a product saved at the same moment is not written over.
      await tx.$queryRaw`SELECT id FROM workspaces WHERE id = ${workspaceId}::uuid FOR UPDATE`;
      await tx.workspaceBrief.upsert({ where: { workspaceId }, create: { workspaceId, createdAt: now, updatedAt: now, updatedById: userId }, update: {} });
      await tx.$queryRaw`SELECT 1 FROM workspace_briefs WHERE workspace_id = ${workspaceId}::uuid FOR UPDATE`;
      const { sections, products } = await this.load(tx, workspaceId);
      const empty = FILL_SECTIONS.filter((section) => (replace || sections[section] === null) && fill[section] !== null);
      const added = products.length === 0 ? fill.products.slice(0, BRIEF_CAPS.products) : [];
      if (empty.length === 0 && added.length === 0) return { sections: empty, products: 0 };
      // Filling again keeps what a description never gives: the link, the sample of the voice, the business's own dates.
      const kept = {
        business: fill.business && { ...fill.business, sendTo: fill.business.sendTo ?? sections.business?.sendTo ?? null },
        voice: fill.voice && { ...fill.voice, sample: sections.voice?.sample ?? null },
        goals: fill.goals && { ...fill.goals, ownDates: sections.goals?.ownDates ?? null },
      };
      const data = Object.fromEntries(empty.map((section) => [section, ((kept as Partial<BriefFill>)[section] ?? fill[section]) as unknown as Prisma.InputJsonValue]));
      if (empty.length > 0) await tx.workspaceBrief.update({ where: { workspaceId }, data });
      // In the draft's order: the list is read by creation time.
      for (const [index, product] of added.entries()) await tx.briefProduct.create({ data: { workspaceId, ...product, createdAt: new Date(now.getTime() + index), updatedAt: now } });
      await this.touch(tx, workspaceId, userId);
      return { sections: empty, products: added.length };
    });
    if (filled.sections.length > 0 || filled.products > 0) this.logger.info({ event: BriefEvent.filled, workspaceId, userId, sections: filled.sections, products: filled.products, replace }, "Brief filled from a draft");
    return filled;
  }

  async addProduct(workspaceId: string, userId: string, input: BriefProductInputDto): Promise<BriefProductDto> {
    const facts = this.productFacts(input);
    const now = this.clock.now();
    const product = await this.prisma.$transaction(async (tx) => {
      // The workspace row is locked, so two adds at once cannot pass the limit together.
      await tx.$queryRaw`SELECT id FROM workspaces WHERE id = ${workspaceId}::uuid FOR UPDATE`;
      if ((await tx.briefProduct.count({ where: { workspaceId } })) >= BRIEF_CAPS.products) throw tooMany();
      const created = await tx.briefProduct.create({ data: { workspaceId, ...facts, createdAt: now, updatedAt: now }, select: productSelect });
      await this.touch(tx, workspaceId, userId);
      return created;
    });
    this.logger.info({ event: BriefEvent.productSaved, workspaceId, productId: product.id, userId, added: true }, "Brief product added");
    return product;
  }

  async updateProduct(workspaceId: string, userId: string, productId: string, input: BriefProductInputDto): Promise<BriefProductDto> {
    const facts = this.productFacts(input);
    const product = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.briefProduct.updateMany({ where: { id: productId, workspaceId }, data: { ...facts, updatedAt: this.clock.now() } });
      if (count === 0) throw noProduct();
      await this.touch(tx, workspaceId, userId);
      return tx.briefProduct.findUniqueOrThrow({ where: { id: productId }, select: productSelect });
    });
    this.logger.info({ event: BriefEvent.productSaved, workspaceId, productId, userId, added: false }, "Brief product changed");
    return product;
  }

  async removeProduct(workspaceId: string, userId: string, productId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.briefProduct.deleteMany({ where: { id: productId, workspaceId } });
      if (count === 0) throw noProduct();
      await this.touch(tx, workspaceId, userId);
    });
    this.logger.info({ event: BriefEvent.productRemoved, workspaceId, productId, userId }, "Brief product removed");
  }

  /** For the account's export: each workspace's brief as saved, with its products. */
  async exportFor(workspaceIds: string[]): Promise<Array<{ workspaceId: string } & BriefSections & { products: Array<Omit<BriefProductDto, "id">> }>> {
    return Promise.all(
      workspaceIds.map(async (workspaceId) => {
        const { sections, products } = await this.load(this.prisma, workspaceId);
        return { workspaceId, ...sections, products: products.map(({ name, description, difference, priceRange, link, isKey }) => ({ name, description, difference, priceRange, link, isKey })) };
      }),
    );
  }

  /** For the admin: how many workspaces there are, how many started a brief, and how many are prepared. */
  async numbers(): Promise<{ workspaces: number; started: number; prepared: number }> {
    const [workspaces, started, prepared] = await Promise.all([
      this.prisma.workspace.count(),
      this.prisma.workspaceBrief.count(),
      this.prisma.workspaceBrief.count({ where: { readyAt: { not: null } } }),
    ]);
    return { workspaces, started, prepared };
  }

  private productFacts(input: BriefProductInputDto): BriefProductFacts {
    const problems: FieldProblem[] = [];
    const link = clean(input.link);
    if (link && !isLink(link)) problems.push({ field: "link", rule: "isUrl" });
    const facts: BriefProductFacts = {
      name: required("name", input.name, problems),
      description: required("description", input.description, problems),
      difference: required("difference", input.difference, problems),
      priceRange: clean(input.priceRange),
      link,
      isKey: input.isKey,
    };
    if (problems.length > 0) throw invalid(problems);
    return facts;
  }

  private async saveSection(workspaceId: string, userId: string, section: SectionColumn, value: object, problems: FieldProblem[]): Promise<void> {
    if (problems.length > 0) throw invalid(problems);
    const now = this.clock.now();
    const json = value as Prisma.InputJsonValue;
    await this.prisma.$transaction(async (tx) => {
      await tx.workspaceBrief.upsert({
        where: { workspaceId },
        create: { workspaceId, [section]: json, createdAt: now, updatedAt: now, updatedById: userId },
        update: { [section]: json },
      });
      await this.touch(tx, workspaceId, userId);
    });
    this.logger.info({ event: BriefEvent.sectionSaved, workspaceId, section, userId }, "Brief section saved");
  }

  /** After any change: who and when, and whether the required sections are all done now. */
  private async touch(tx: Db, workspaceId: string, userId: string): Promise<void> {
    const now = this.clock.now();
    const { sections, products, readyAt } = await this.load(tx, workspaceId);
    const ready = isReady(completion(sections, products.length));
    const nextReadyAt = ready ? (readyAt ?? now) : null;
    await tx.workspaceBrief.upsert({
      where: { workspaceId },
      create: { workspaceId, createdAt: now, updatedAt: now, updatedById: userId, readyAt: nextReadyAt },
      update: { updatedAt: now, updatedById: userId, readyAt: nextReadyAt },
    });
  }

  private async load(db: Db | PrismaService, workspaceId: string): Promise<{ sections: BriefSections; products: BriefProductDto[]; updatedAt: Date | null; readyAt: Date | null }> {
    const [brief, products] = await Promise.all([
      db.workspaceBrief.findUnique({ where: { workspaceId } }),
      db.briefProduct.findMany({ where: { workspaceId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: productSelect }),
    ]);
    // Each section was checked by the rules when it was saved.
    const sections: BriefSections = {
      business: (brief?.business ?? null) as BriefBusiness | null,
      audience: (brief?.audience ?? null) as BriefAudience | null,
      voice: (brief?.voice ?? null) as BriefVoice | null,
      goals: (brief?.goals ?? null) as BriefGoals | null,
      channels: (brief?.channels ?? null) as BriefChannels | null,
      rules: (brief?.rules ?? null) as BriefRules | null,
    };
    return { sections, products, updatedAt: brief?.updatedAt ?? null, readyAt: brief?.readyAt ?? null };
  }
}
