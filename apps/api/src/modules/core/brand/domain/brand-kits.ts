import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { BRAND_CAPS, type BrandFacts, cleanText, FONT_CHOICES, normalizeHex } from "./brand-rules";
import type { BrandColorDto, BrandColorInputDto, BrandFontsDto, BrandKitDto } from "./brand.dto";
import { BrandEvent } from "./brand.events";

const invalid = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field, rule }]);
const noColor = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such colour in this workspace");
const tooMany = () => new AppException(ErrorCode.brand_colors_full, HttpStatus.CONFLICT, `A workspace holds at most ${BRAND_CAPS.colors} colours`);

const colorSelect = { id: true, hex: true, name: true, role: true } as const;

/**
 * A workspace's colours and fonts (docs/features/brand-assets.md). Its logos and photos are files
 * (modules/core/files). Who may call what is the controllers' job. Colour and font names are never logged.
 */
@Injectable()
export class BrandKits {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BrandKits.name);
  }

  async get(workspaceId: string): Promise<BrandKitDto> {
    const [colors, brand] = await Promise.all([
      this.prisma.brandColor.findMany({ where: { workspaceId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: colorSelect }),
      this.prisma.workspaceBrand.findUnique({ where: { workspaceId }, select: { headingFont: true, bodyFont: true } }),
    ]);
    return { colors, fonts: { heading: brand?.headingFont ?? null, body: brand?.bodyFont ?? null }, fontChoices: [...FONT_CHOICES] };
  }

  /** What the brief carries of the brand. */
  async facts(workspaceId: string): Promise<BrandFacts> {
    const { colors, fonts } = await this.get(workspaceId);
    return { colors, headingFont: fonts.heading, bodyFont: fonts.body };
  }

  async saveFonts(workspaceId: string, userId: string, input: BrandFontsDto): Promise<void> {
    const data = { headingFont: cleanText(input.heading), bodyFont: cleanText(input.body), updatedAt: this.clock.now(), updatedById: userId };
    await this.prisma.workspaceBrand.upsert({ where: { workspaceId }, create: { workspaceId, ...data }, update: data });
    this.logger.info({ event: BrandEvent.fontsSaved, workspaceId, userId, heading: data.headingFont !== null, body: data.bodyFont !== null }, "Brand fonts saved");
  }

  async addColor(workspaceId: string, userId: string, input: BrandColorInputDto): Promise<BrandColorDto> {
    const data = this.colorFacts(input);
    const color = await this.prisma.$transaction(async (tx) => {
      // The workspace row is locked, so two adds at once cannot both take the last place.
      await tx.$queryRaw`SELECT 1 FROM "workspaces" WHERE "id" = ${workspaceId}::uuid FOR UPDATE`;
      if ((await tx.brandColor.count({ where: { workspaceId } })) >= BRAND_CAPS.colors) throw tooMany();
      return tx.brandColor.create({ data: { workspaceId, ...data, createdAt: this.clock.now() }, select: colorSelect });
    });
    this.logger.info({ event: BrandEvent.colorSaved, workspaceId, userId, colorId: color.id, added: true }, "Brand colour added");
    return color;
  }

  async updateColor(workspaceId: string, userId: string, colorId: string, input: BrandColorInputDto): Promise<BrandColorDto> {
    const data = this.colorFacts(input);
    const { count } = await this.prisma.brandColor.updateMany({ where: { id: colorId, workspaceId }, data });
    if (count === 0) throw noColor();
    this.logger.info({ event: BrandEvent.colorSaved, workspaceId, userId, colorId, added: false }, "Brand colour changed");
    return { id: colorId, ...data };
  }

  /**
   * Sets the colours of these roles (taken from the logo): the oldest colour of each role gets the
   * new value, or one is added. Names are cleared, as the old name may no longer fit.
   */
  async setRoleColors(workspaceId: string, userId: string, colors: Partial<Record<"main" | "accent", string>>): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "workspaces" WHERE "id" = ${workspaceId}::uuid FOR UPDATE`;
      for (const [role, hex] of Object.entries(colors) as Array<["main" | "accent", string]>) {
        const current = await tx.brandColor.findFirst({ where: { workspaceId, role }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
        if (current) await tx.brandColor.update({ where: { id: current.id }, data: { hex, name: null } });
        else {
          if ((await tx.brandColor.count({ where: { workspaceId } })) >= BRAND_CAPS.colors) throw tooMany();
          await tx.brandColor.create({ data: { workspaceId, hex, name: null, role, createdAt: this.clock.now() } });
        }
      }
    });
    this.logger.info({ event: BrandEvent.colorsFromLogo, workspaceId, userId, roles: Object.keys(colors) }, "Brand colours taken from the logo");
  }

  async removeColor(workspaceId: string, userId: string, colorId: string): Promise<void> {
    const { count } = await this.prisma.brandColor.deleteMany({ where: { id: colorId, workspaceId } });
    if (count === 0) throw noColor();
    this.logger.info({ event: BrandEvent.colorRemoved, workspaceId, userId, colorId }, "Brand colour removed");
  }

  /** For the account's export: each workspace's colours and fonts. */
  async exportFor(workspaceIds: string[]): Promise<Array<{ workspaceId: string } & BrandFacts>> {
    return Promise.all(workspaceIds.map(async (workspaceId) => ({ workspaceId, ...(await this.facts(workspaceId)) })));
  }

  private colorFacts(input: BrandColorInputDto) {
    const hex = normalizeHex(input.hex);
    if (!hex) throw invalid("hex", "isHexColor");
    return { hex, name: cleanText(input.name), role: input.role ?? null };
  }
}
