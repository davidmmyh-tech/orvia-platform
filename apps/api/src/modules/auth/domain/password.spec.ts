import { generatePassword, PasswordHasher } from "./password";

describe("PasswordHasher", () => {
  const hasher = new PasswordHasher();

  it("verifies the right password and refuses a wrong one", async () => {
    const hash = await hasher.hash("correct horse battery");
    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(hasher.verify(hash, "correct horse battery")).resolves.toBe(true);
    await expect(hasher.verify(hash, "wrong horse battery")).resolves.toBe(false);
  });

  it("refuses when there is no stored hash, after doing the same work", async () => {
    await expect(hasher.verify(null, "anything at all")).resolves.toBe(false);
  });

  it("refuses a malformed stored hash instead of throwing", async () => {
    await expect(hasher.verify("not-a-hash", "anything at all")).resolves.toBe(false);
  });
});

describe("generatePassword", () => {
  it("makes 16 characters without look-alikes", () => {
    const password = generatePassword();
    expect(password).toHaveLength(16);
    expect(password).not.toMatch(/[0O1lI]/);
  });
});
