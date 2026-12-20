import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { type PlacedAddress, readAddress } from "@orvistra/templates";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { type StoreScope, Stores } from "@/modules/core/sites/sites.module";
import { Carts } from "./carts";
import { minorUnits, textOf } from "./catalog-rules";
import { CommerceEvent } from "./commerce.events";
import { refused } from "./errors";
import type { AskCodeDto, SaveAddressDto, ShopperAccountDto, ShopperExportDto, SignedInDto, ShopperSignInDto, StaffShopperDto } from "./shopper-accounts.dto";
import { ShopperSessionStore } from "./shopper-sessions";
import { addressInputOf, ADDRESSES_MAX, CODE_MINUTES, CODE_TRIES, CODES_PER_EMAIL_HOUR, CODES_PER_IP_HOUR, CODES_PER_STORE_HOUR, hourOf, isEmail, newCode, normalEmail, typedCode } from "./shopper-rules";

/** The signed-in shopper a storefront request acts for: their account in that store, and nothing of any other. */
export interface Shopper {
  id: string;
  email: string;
}

/** A code waiting in Redis. `expiresAt` is the clock's (ms); Redis forgets the key a little after it. */
type CodeState = { hash: string; tries: number; expiresAt: number };

const HOUR_MS = 60 * 60 * 1000;
const HISTORY = 50;
const digest = (value: string) => createHash("sha256").update(value).digest("base64url");
const codeKey = (storeId: string, email: string) => `shopper-code:${digest(`${storeId}|${email}`)}`;
const codeHash = (storeId: string, email: string, code: string) => digest(`${storeId}|${email}|${code}`);

const invalidCode = () => new AppException(ErrorCode.shopper_code_invalid, HttpStatus.BAD_REQUEST, "The code is wrong, used or too old", [{ field: "code", rule: "invalid" }]);
const notOpen = () => new AppException(ErrorCode.store_not_open, HttpStatus.CONFLICT, "The store takes no sign-ins now");
const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Shopper not found");

/**
 * A shopper's account in one store (docs/features/commerce/shopper-accounts.md): a code sent to
 * their email signs them in, so the email is proven and every order the store took with it is
 * theirs to see; their saved addresses; joining the cart they had as a guest; and deleting the
 * account, by themselves or by Orvistra's staff on their request. The account is the merchant's
 * store's and no other: the same email in another store is another account.
 */
@Injectable()
export class ShopperAccounts {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly sessions: ShopperSessionStore,
    private readonly carts: Carts,
    private readonly stores: Stores,
    private readonly briefs: Briefs,
    private readonly notifications: Notifications,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ShopperAccounts.name);
  }

  /**
   * Sends a sign-in code, replacing any code sent before. Answered the same whether an account
   * exists or not. Counted per store and email, per shopper's address and per store, each by the hour.
   */
  async askCode(scope: StoreScope, input: AskCodeDto, ip: string | null): Promise<void> {
    const email = normalEmail(input.email);
    if (!isEmail(email)) throw refused([{ field: "email", rule: "invalid" }]);
    if (!(await this.stores.isPublic(scope))) throw notOpen();
    await this.count(scope.storeId, email, ip);

    const code = newCode();
    const life = CODE_MINUTES * 60 * 1000;
    await this.redis.set(codeKey(scope.storeId, email), JSON.stringify({ hash: codeHash(scope.storeId, email, code), tries: 0, expiresAt: this.clock.now().getTime() + life } satisfies CodeState), "PX", 2 * life);
    const store = await this.prisma.store.findUniqueOrThrow({ where: { id: scope.storeId }, select: { workspaceId: true } });
    const brand = (await this.briefs.get(store.workspaceId)).brandName;
    await this.notifications.send({ template: "store_sign_in_code", to: email, locale: input.language, params: { store: brand, code, minutes: CODE_MINUTES }, sender: { name: brand, replyTo: null } }, `shopper-code-${randomUUID()}`);
    this.logger.info({ event: CommerceEvent.shopperCodeSent, storeId: scope.storeId }, "Sign-in code sent");
  }

  /**
   * Signs in with the code: single use, 10 minutes, 5 tries. Makes the account the first time.
   * The cart the shopper had as a guest joins the account's.
   */
  async signIn(scope: StoreScope, input: ShopperSignInDto, guestCart: string | null | undefined): Promise<SignedInDto> {
    const email = normalEmail(input.email);
    const code = typedCode(input.code);
    const key = codeKey(scope.storeId, email);
    const raw = await this.redis.get(key);
    if (!code || !raw || !isEmail(email)) throw this.refuse(scope, "no_code");
    const state = JSON.parse(raw) as CodeState;
    if (this.clock.now().getTime() > state.expiresAt) {
      await this.redis.del(key);
      throw this.refuse(scope, "expired");
    }
    const given = Buffer.from(codeHash(scope.storeId, email, code));
    if (given.length !== state.hash.length || !timingSafeEqual(given, Buffer.from(state.hash))) {
      // A wrong try counts; the fifth ends the code. The rest of its life is kept.
      if (state.tries + 1 >= CODE_TRIES) await this.redis.del(key);
      else await this.redis.set(key, JSON.stringify({ ...state, tries: state.tries + 1 }), "KEEPTTL");
      throw this.refuse(scope, "wrong");
    }
    // Only the first to take it signs in: the same code sent twice at once works once.
    if ((await this.redis.del(key)) === 0) throw this.refuse(scope, "used");

    const now = this.clock.now();
    const account = await this.prisma.shopperAccount.upsert({
      where: { storeId_email: { storeId: scope.storeId, email } },
      create: { storeId: scope.storeId, email, createdAt: now, lastSignedInAt: now },
      update: { lastSignedInAt: now },
      select: { id: true, createdAt: true },
    });
    await this.carts.join(scope, guestCart, account.id);
    const session = await this.sessions.create(account.id);
    this.logger.info({ event: CommerceEvent.shopperSignedIn, storeId: scope.storeId, shopperId: account.id, made: account.createdAt.getTime() === now.getTime() }, "Shopper signed in");
    return { session };
  }

  /** The shopper a session token opens in this store; null when it opens nothing here, another store's account included. */
  async current(scope: StoreScope, token: string | undefined): Promise<Shopper | null> {
    if (!token) return null;
    const session = await this.sessions.touch(token);
    if (!session) return null;
    return this.prisma.shopperAccount.findFirst({ where: { id: session.ownerId, storeId: scope.storeId }, select: { id: true, email: true } });
  }

  async signOut(token: string | undefined): Promise<void> {
    if (token) await this.sessions.revoke(token);
  }

  /** The account as its pages show it: the email, the saved addresses, the store's orders placed with the email. */
  async view(scope: StoreScope, shopper: Shopper): Promise<ShopperAccountDto> {
    const [addresses, orders] = await Promise.all([
      this.prisma.shopperAddress.findMany({ where: { accountId: shopper.id }, orderBy: { createdAt: "asc" }, select: { id: true, address: true } }),
      this.prisma.order.findMany({ where: { storeId: scope.storeId, shopperEmail: shopper.email }, orderBy: { placedAt: "desc" }, take: HISTORY, select: { reference: true, placedAt: true, status: true, total: true, currency: true, trackingToken: true } }),
    ]);
    return {
      email: shopper.email,
      addresses: addresses.map((row) => {
        const address = row.address as unknown as PlacedAddress;
        return { id: row.id, address, input: addressInputOf(address) };
      }),
      orders: orders.map((order) => ({ reference: order.reference, placedAt: order.placedAt.toISOString(), status: order.status, total: order.total, currency: order.currency, minorUnits: minorUnits(order.currency), token: order.trackingToken })),
    };
  }

  /** Saves an address, checked as the checkout checks one. */
  async saveAddress(scope: StoreScope, shopper: Shopper, input: SaveAddressDto): Promise<ShopperAccountDto> {
    const store = await this.prisma.store.findUniqueOrThrow({ where: { id: scope.storeId }, select: { country: true } });
    const read = readAddress(store.country ?? "", input.address);
    if ("problems" in read) throw refused(read.problems.map((problem) => ({ field: `address.${problem.field}`, rule: problem.problem })));
    if ((await this.prisma.shopperAddress.count({ where: { accountId: shopper.id } })) >= ADDRESSES_MAX) throw refused([{ field: "address", rule: "too_many" }]);
    await this.prisma.shopperAddress.create({ data: { accountId: shopper.id, address: read.address as unknown as Prisma.InputJsonObject, createdAt: this.clock.now() } });
    return this.view(scope, shopper);
  }

  async removeAddress(scope: StoreScope, shopper: Shopper, addressId: string): Promise<ShopperAccountDto> {
    const { count } = await this.prisma.shopperAddress.deleteMany({ where: { id: addressId, accountId: shopper.id } });
    if (count === 0) throw notFound();
    return this.view(scope, shopper);
  }

  /** Everything the store keeps about this email: the account, its addresses, and the orders placed with it, as they were placed. */
  async exportOf(scope: StoreScope, shopper: Shopper): Promise<ShopperExportDto> {
    const account = await this.prisma.shopperAccount.findUniqueOrThrow({ where: { id: shopper.id }, select: { email: true, createdAt: true, lastSignedInAt: true, addresses: { orderBy: { createdAt: "asc" }, select: { address: true, createdAt: true } } } });
    const orders = await this.prisma.order.findMany({
      where: { storeId: scope.storeId, shopperEmail: shopper.email },
      orderBy: { placedAt: "asc" },
      select: { reference: true, placedAt: true, status: true, currency: true, subtotal: true, discount: true, shipping: true, total: true, shopperName: true, shopperPhone: true, shopperEmail: true, address: true, lines: { orderBy: { position: "asc" }, select: { title: true, quantity: true, unitPrice: true, lineTotal: true } } },
    });
    return {
      account: { email: account.email, createdAt: account.createdAt.toISOString(), lastSignedInAt: account.lastSignedInAt.toISOString() },
      addresses: account.addresses.map((row) => ({ address: row.address, savedAt: row.createdAt.toISOString() })),
      orders: orders.map((order) => ({ ...order, placedAt: order.placedAt.toISOString(), lines: order.lines.map((line) => ({ ...line, title: textOf(line.title) })) })),
    };
  }

  /** The shopper deletes their account: it, its addresses, its cart and every session go. The orders stay, as they were placed. */
  async remove(scope: StoreScope, shopper: Shopper): Promise<void> {
    await this.erase(scope.storeId, shopper.id);
    this.logger.info({ event: CommerceEvent.shopperDeleted, storeId: scope.storeId, shopperId: shopper.id, by: "shopper" }, "Shopper deleted their account");
  }

  // ---- Orvistra's staff, answering a shopper's request (owner, 2026-12-20) ----

  async findForStaff(storeId: string, typed: string): Promise<StaffShopperDto | null> {
    const email = normalEmail(typed);
    const account = await this.prisma.shopperAccount.findUnique({ where: { storeId_email: { storeId, email } }, select: { id: true, email: true, createdAt: true, lastSignedInAt: true, _count: { select: { addresses: true } } } });
    if (!account) return null;
    const orders = await this.prisma.order.count({ where: { storeId, shopperEmail: email } });
    return { id: account.id, email: account.email, createdAt: account.createdAt.toISOString(), lastSignedInAt: account.lastSignedInAt.toISOString(), addresses: account._count.addresses, orders };
  }

  async exportForStaff(storeId: string, shopperId: string, staffId: string): Promise<ShopperExportDto> {
    const account = await this.prisma.shopperAccount.findFirst({ where: { id: shopperId, storeId }, select: { id: true, email: true } });
    if (!account) throw notFound();
    const data = await this.exportOf({ storeId } as StoreScope, account);
    await this.audit.record({ actor: staffActor(staffId), action: AuditAction.shopperExported, target: { type: AuditTarget.shopper, id: shopperId }, after: { storeId } });
    return data;
  }

  async removeForStaff(storeId: string, shopperId: string, staffId: string): Promise<void> {
    const account = await this.prisma.shopperAccount.findFirst({ where: { id: shopperId, storeId }, select: { id: true } });
    if (!account) throw notFound();
    await this.erase(storeId, shopperId);
    await this.audit.record({ actor: staffActor(staffId), action: AuditAction.shopperDeleted, target: { type: AuditTarget.shopper, id: shopperId }, before: { storeId } });
    this.logger.info({ event: CommerceEvent.shopperDeleted, storeId, shopperId, by: "staff" }, "Staff deleted a shopper's account");
  }

  private async erase(storeId: string, shopperId: string): Promise<void> {
    await this.prisma.shopperAccount.deleteMany({ where: { id: shopperId, storeId } });
    await this.sessions.revokeAll(shopperId);
  }

  /** Counts this ask three ways; past any bound, nothing is sent and the caller is told to wait. */
  private async count(storeId: string, email: string, ip: string | null): Promise<void> {
    const hour = hourOf(this.clock.now());
    const bounds: Array<[string, number]> = [
      [`shopper-codes:email:${digest(`${storeId}|${email}`)}:${String(hour)}`, CODES_PER_EMAIL_HOUR],
      [`shopper-codes:store:${storeId}:${String(hour)}`, CODES_PER_STORE_HOUR],
      ...(ip ? [[`shopper-codes:ip:${digest(ip)}:${String(hour)}`, CODES_PER_IP_HOUR] as [string, number]] : []),
    ];
    const multi = this.redis.multi();
    for (const [key] of bounds) multi.incr(key).pexpire(key, 2 * HOUR_MS);
    const counts = ((await multi.exec()) ?? []).filter((_, at) => at % 2 === 0).map(([, value]) => Number(value));
    const over = bounds.findIndex(([, bound], at) => (counts[at] ?? 0) > bound);
    if (over >= 0) {
      this.logger.warn({ event: CommerceEvent.shopperCodeLimited, storeId, by: ["email", "store", "ip"][over] }, "Sign-in codes asked too often");
      throw new AppException(ErrorCode.rate_limited, HttpStatus.TOO_MANY_REQUESTS, "Too many sign-in codes asked; wait");
    }
  }

  private refuse(scope: StoreScope, why: "no_code" | "expired" | "wrong" | "used"): AppException {
    this.logger.info({ event: CommerceEvent.shopperSignInRefused, storeId: scope.storeId, why }, "Sign-in code refused");
    return invalidCode();
  }
}
