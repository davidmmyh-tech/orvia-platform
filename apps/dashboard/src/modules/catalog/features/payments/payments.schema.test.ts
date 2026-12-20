import { describe, expect, it } from "vitest";
import type { OfferedGateway } from "../../shared/catalog.service";
import { GATEWAY_KEY_MAX, keysSchema, keyValues, toKeysBody } from "./payments.schema";

const gateway: OfferedGateway = { name: "simulated", simulated: true, keyFields: [{ name: "publicKey", secret: false }, { name: "secretKey", secret: true }] };

describe("a gateway's keys", () => {
  it("asks for each key, none empty and none too long", () => {
    const schema = keysSchema(gateway);
    expect(schema.safeParse({ publicKey: "pk_test", secretKey: "sim_sk_test" }).success).toBe(true);
    const empty = schema.safeParse({ publicKey: "pk_test", secretKey: "  " });
    expect(empty.success ? [] : empty.error.issues.map((issue) => [issue.path[0], issue.message])).toEqual([["secretKey", "validation.required"]]);
    expect(schema.safeParse({ publicKey: "pk_test", secretKey: "x".repeat(GATEWAY_KEY_MAX + 1) }).success).toBe(false);
  });

  it("starts empty and sends each key trimmed", () => {
    expect(keyValues(gateway)).toEqual({ publicKey: "", secretKey: "" });
    expect(toKeysBody(gateway, { publicKey: " pk_test ", secretKey: "sim_sk_test\n" })).toEqual({ publicKey: "pk_test", secretKey: "sim_sk_test" });
  });
});
