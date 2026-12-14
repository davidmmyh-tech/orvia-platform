import { unavailableDependency } from "./dependency-unavailable";

const error = (name: string, props: Record<string, unknown> = {}, message = "boom") =>
  Object.assign(new Error(message), { name, ...props });

describe("unavailableDependency", () => {
  it.each([
    ["Prisma 7 pg adapter, connection refused", error("PrismaClientKnownRequestError", { code: "ECONNREFUSED" })],
    ["Prisma can't reach the database", error("PrismaClientKnownRequestError", { code: "P1001" })],
    ["Prisma pool timeout", error("PrismaClientKnownRequestError", { code: "P2024" })],
    ["Prisma failed to start", error("PrismaClientInitializationError")],
    ["the pool had no free connection in time", new Error("timeout exceeded when trying to connect")],
  ])("maps %s to the database", (_, exception) => {
    expect(unavailableDependency(exception)).toBe("database");
  });

  it.each([
    ["ioredis gave up retrying", error("MaxRetriesPerRequestError")],
    ["ioredis connection closed", new Error("Connection is closed.")],
    ["a wrapped Redis error", new Error("outer", { cause: error("MaxRetriesPerRequestError") })],
  ])("maps %s to Redis", (_, exception) => {
    expect(unavailableDependency(exception)).toBe("redis");
  });

  it.each([
    ["a unique constraint violation", error("PrismaClientKnownRequestError", { code: "P2002" })],
    ["a Prisma validation error", error("PrismaClientValidationError")],
    ["a plain bug", new TypeError("x is undefined")],
    ["a non-error", "nope"],
    ["null", null],
  ])("leaves %s alone", (_, exception) => {
    expect(unavailableDependency(exception)).toBeNull();
  });
});
