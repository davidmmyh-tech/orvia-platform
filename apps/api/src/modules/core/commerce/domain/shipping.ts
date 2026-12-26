import { Injectable } from "@nestjs/common";
import { phoneOf, placesOf } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { StoreChanges, StoreOrderNumbers } from "@/modules/core/sites/sites.module";
import { Catalogs } from "./catalogs";
import { isWritten, type LocalText, STORE_COUNTRY, STORE_CURRENCY, STORE_MINOR_UNITS, textOf, tidyText } from "./catalog-rules";
import type { CheckoutSettingsDto, SaveOrderChatDto, SaveShippingDto, ShippingWayDto } from "./checkout.dto";
import { CommerceEvent } from "./commerce.events";
import { refused } from "./errors";

const WAY_FIELDS = { id: true, kind: true, name: true, price: true, freeOver: true, zones: true, deliveryTime: true, pickupAddress: true } as const;

type WayRow = { id: string; kind: "delivery" | "pickup"; name: unknown; price: number; freeOver: number | null; zones: string[]; deliveryTime: unknown; pickupAddress: unknown };

export const toWay = (row: WayRow): ShippingWayDto => ({
  id: row.id,
  kind: row.kind,
  name: textOf(row.name),
  price: row.price,
  freeOver: row.freeOver,
  zones: row.zones,
  deliveryTime: textOf(row.deliveryTime),
  pickupAddress: row.kind === "pickup" ? textOf(row.pickupAddress) : null,
});

/**
 * How a store's orders reach shoppers, and the number shoppers chat with about an order
 * (docs/features/commerce/checkout.md). Anyone in the workspace reads them; the owner and admins
 * change them, like the catalog's settings. A way is a price the merchant types: no carrier is asked.
 */
@Injectable()
export class Shipping {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orderNumbers: StoreOrderNumbers,
    private readonly catalogs: Catalogs,
    private readonly changes: StoreChanges,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Shipping.name);
  }

  async get(workspaceId: string): Promise<Omit<CheckoutSettingsDto, "canManage">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const [ways, facts] = await Promise.all([
      this.prisma.shippingWay.findMany({ where: { storeId: store.id }, orderBy: { position: "asc" }, select: WAY_FIELDS }),
      this.orderNumbers.parts({ storeId: store.id }),
    ]);
    return { country: STORE_COUNTRY, currency: STORE_CURRENCY, minorUnits: STORE_MINOR_UNITS, ways: ways.map(toWay), orderChatPhone: facts.own, orderChatDefault: facts.fromBusiness };
  }

  /** The whole list, in order. A way left out is removed: the orders that used it keep their own copy. */
  async save(workspaceId: string, input: SaveShippingDto, actorId: string): Promise<Omit<CheckoutSettingsDto, "canManage">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const problems: { field: string; rule: string }[] = [];
    const places = placesOf(STORE_COUNTRY);
    const zoneKeys = new Set(places?.map((place) => place.key) ?? []);
    const ways = input.ways.map((way, index) => {
      const at = (field: string) => `ways.${String(index)}.${field}`;
      const name = tidyText(way.name);
      if (!isWritten(name)) problems.push({ field: at("name"), rule: "required" });
      const zones = [...new Set(way.zones ?? [])];
      if (zones.length > 0 && (way.kind === "pickup" || !places)) problems.push({ field: at("zones"), rule: "not_taken" });
      else if (zones.some((zone) => !zoneKeys.has(zone))) problems.push({ field: at("zones"), rule: "unknown" });
      const pickupAddress: LocalText | null = way.kind === "pickup" ? tidyText(way.pickupAddress) : null;
      if (pickupAddress && !isWritten(pickupAddress)) problems.push({ field: at("pickupAddress"), rule: "required" });
      return { id: way.id, kind: way.kind, name, price: way.price, freeOver: way.freeOver ?? null, zones, deliveryTime: tidyText(way.deliveryTime), pickupAddress };
    });
    if (problems.length > 0) throw refused(problems);

    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM stores WHERE id = ${store.id}::uuid FOR UPDATE`;
      const before = await tx.shippingWay.findMany({ where: { storeId: store.id }, orderBy: { position: "asc" }, select: WAY_FIELDS });
      const known = new Set(before.map((way) => way.id));
      const unknown = ways.findIndex((way) => way.id !== undefined && !known.has(way.id));
      if (unknown >= 0) throw refused([{ field: `ways.${String(unknown)}.id`, rule: "unknown" }]);
      const kept = new Set(ways.flatMap((way) => (way.id ? [way.id] : [])));
      await tx.shippingWay.deleteMany({ where: { storeId: store.id, id: { notIn: [...kept] } } });
      for (const [position, way] of ways.entries()) {
        const data = { kind: way.kind, position, name: way.name, price: way.price, freeOver: way.freeOver, zones: way.zones, deliveryTime: way.deliveryTime, pickupAddress: way.pickupAddress ?? Prisma.DbNull, updatedAt: now };
        if (way.id) await tx.shippingWay.update({ where: { id: way.id }, data });
        else await tx.shippingWay.create({ data: { ...data, storeId: store.id, createdAt: now } });
      }
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.shippingSaved, target: { type: AuditTarget.store, id: store.id }, before: { ways: before.length }, after: { ways: ways.length, deliveries: ways.filter((way) => way.kind === "delivery").length, pickups: ways.filter((way) => way.kind === "pickup").length } }, tx);
    });
    this.logger.info({ event: CommerceEvent.shippingSaved, workspaceId, storeId: store.id, ways: ways.length, actorId }, "Shipping saved");
    return this.get(workspaceId);
  }

  /**
   * The number shoppers chat with about an order. Null leaves the business's WhatsApp, if it gave
   * one (`StoreOrderNumbers`). A custom page's chat block draws the number, so a change forgets the
   * store's kept pages: written with the save, sent once it is committed (store-changes.ts).
   */
  async saveOrderChat(workspaceId: string, input: SaveOrderChatDto, actorId: string): Promise<Omit<CheckoutSettingsDto, "canManage">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const typed = input.phone?.trim() ? input.phone : null;
    const phone = typed === null ? null : phoneOf(STORE_COUNTRY, typed);
    if (typed !== null && phone === null) throw refused([{ field: "phone", rule: "invalid" }]);
    const owed = await this.prisma.$transaction(async (tx) => {
      const before = await tx.store.findUniqueOrThrow({ where: { id: store.id }, select: { orderChatPhone: true, slug: true } });
      await tx.store.update({ where: { id: store.id }, data: { orderChatPhone: phone, updatedAt: this.clock.now() } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.orderChatChanged, target: { type: AuditTarget.store, id: store.id }, before: { set: before.orderChatPhone !== null }, after: { set: phone !== null } }, tx);
      return before.orderChatPhone === phone ? null : this.changes.write(tx, store.id, { slugs: [before.slug] });
    });
    await this.changes.send([owed]);
    this.logger.info({ event: CommerceEvent.orderChatSaved, workspaceId, storeId: store.id, set: phone !== null, actorId }, "Order chat number saved");
    return this.get(workspaceId);
  }
}
