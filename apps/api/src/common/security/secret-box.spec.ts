import { randomBytes } from "node:crypto";
import { openSecret, sealedVersion, sealSecret } from "./secret-box";

describe("secret box", () => {
  const key = randomBytes(32);

  it("opens what it sealed, and never shows the secret in the sealed form", () => {
    const sealed = sealSecret('{"secretKey":"sim_sk_test-not-real"}', key);
    expect(sealed).not.toContain("sim_sk");
    expect(openSecret(sealed, key)).toBe('{"secretKey":"sim_sk_test-not-real"}');
    expect(sealedVersion(sealed)).toBe(1);
  });

  it("seals the same secret differently each time", () => {
    expect(sealSecret("same", key)).not.toBe(sealSecret("same", key));
  });

  it("opens nothing under another key, changed bytes or another shape", () => {
    const sealed = sealSecret("secret", key);
    expect(openSecret(sealed, randomBytes(32))).toBeNull();
    const parts = sealed.split(".");
    parts[3] = Buffer.from("SECRET").toString("base64url");
    expect(openSecret(parts.join("."), key)).toBeNull();
    expect(openSecret("plain text", key)).toBeNull();
  });
});
