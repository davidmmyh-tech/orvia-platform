/** Test data for the orders, shoppers and sales pages, typed from the API client. Fake values only. */
import type { MerchantOrder, OrderCounts, OrderRow, Sales, ShoppersPage } from "./orders.service";
import { text } from "./test-fixtures";

export const counts: OrderCounts = { received: 2, oldestReceivedAt: "2027-03-01T08:00:00.000Z", approved: 1, shipped: 0 };

export const row: OrderRow = {
  id: "o1",
  reference: "TEST-1001",
  status: "received",
  paymentStatus: "unpaid",
  paymentMethod: "cash",
  channel: "website",
  placedAt: "2027-03-01T08:00:00.000Z",
  shopperName: "Test Shopper 1",
  shopperPhone: "+201000000001",
  pieces: 2,
  total: 26100,
  currency: "EGP",
  minorUnits: 2,
  wayKind: "delivery",
};

export const order: MerchantOrder = {
  ...row,
  shopperEmail: "shopper-1@example.test",
  note: "",
  merchantNote: "",
  language: "en",
  address: { governorate: { key: "cairo", name: text("Test Governorate", "محافظة تجريبية") }, area: { key: "area-1", name: text("Test Area", "منطقة تجريبية") }, city: null, line: "1 Test Street" },
  way: { id: "way-1", kind: "delivery", name: text("Test delivery", "توصيل تجريبي"), cost: 2000, freeOver: null, deliveryTime: text("2 days", "يومان"), pickupAddress: null },
  lines: [{ id: "l1", productId: "p1", variantId: "v1", title: text("Test product 1", "منتج تجريبي 1"), options: [], answers: [], sku: "TEST-1", quantity: 2, unitPrice: 12050, lineTotal: 24100, unitCost: 4000 }],
  subtotal: 24100,
  discount: null,
  shipping: 2000,
  source: null,
  courier: null,
  trackingNumber: null,
  restocked: null,
  next: ["approved", "declined"],
  paymentNext: [],
  editable: true,
  events: [{ kind: "placed", from: null, to: "received", byName: null, at: "2027-03-01T08:00:00.000Z" }],
};

export const shoppers: ShoppersPage = {
  items: [{ name: "Test Shopper 1", phone: "+201000000001", email: "shopper-1@example.test", orders: 3, total: 50000, firstAt: "2027-01-01T08:00:00.000Z", lastAt: "2027-03-01T08:00:00.000Z" }],
  nextCursor: null,
  currency: "EGP",
  minorUnits: 2,
};

const waiting = { count: 0, oldestSince: null };
export const sales: Sales = {
  period: { first: "2027-02-01", last: "2027-03-02", previousFirst: "2027-01-02", previousLast: "2027-01-31", timeZone: "Africa/Cairo" },
  currency: "EGP",
  minorUnits: 2,
  money: {
    received: { now: 150000, before: 100000 },
    delivered: { now: 90000, before: 90000 },
    paid: { now: 90000, before: 80000 },
    averageOrder: { now: 30000, before: 25000 },
    shipping: { now: 10000, before: 8000 },
    kept: { now: 60000, before: 50000 },
    linesWithoutCost: 1,
  },
  orders: { count: { now: 5, before: 4 }, byDay: [{ day: "2027-03-01", orders: 2, sales: 50000, visits: 20 }], byHour: [{ weekday: 1, hour: 20, orders: 2 }], bySource: [{ source: "website", orders: 5, sales: 150000 }], cash: 5 },
  ends: [{ status: "delivered", orders: 3, share: 0.6, total: 90000 }],
  times: { approve: { now: 2, before: 4 }, ship: { now: null, before: null }, deliver: { now: 30, before: 24 } },
  products: {
    byMoney: [{ productId: "p1", variantId: "v1", title: text("Test product 1", "منتج تجريبي 1"), options: [], pieces: 6, sales: 72300, orders: 3 }],
    byPieces: [{ productId: "p1", variantId: "v1", title: text("Test product 1", "منتج تجريبي 1"), options: [], pieces: 6, sales: 72300, orders: 3 }],
    byCategory: [],
    soldNothing: 0,
    soldNothingSome: [],
    endedBadly: [],
  },
  stock: { outOfStock: 1, low: 2, pieces: 40, value: 400000, lasting: [] },
  shoppers: { new: 3, returning: 1, orderedAgain: 0.25, best: [{ name: "Test Shopper 1", orders: 3, total: 50000 }], byPlace: [] },
  waiting: { received: { count: 2, oldestSince: "2027-03-01T08:00:00.000Z" }, approved: waiting, shipped: waiting },
  visits: { visits: { now: 120, before: 100 }, views: { now: 300, before: 260 }, ordered: { now: 0.04, before: 0.03 }, landings: [{ page: "home", visits: 80 }] },
};

/** What a member sees: the same numbers without money. */
export const memberSales: Sales = {
  ...sales,
  money: null,
  orders: { ...sales.orders, bySource: sales.orders.bySource.map((source) => ({ ...source, sales: null })) },
  products: { ...sales.products, byMoney: [] },
  stock: { ...sales.stock, value: null },
  shoppers: { ...sales.shoppers, best: null },
};
