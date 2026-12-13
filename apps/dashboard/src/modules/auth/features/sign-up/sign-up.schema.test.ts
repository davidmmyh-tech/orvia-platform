import { describe, expect, it } from "vitest";
import { signUpDefaults, signUpSchema, toRegisterBody } from "./sign-up.schema";

const valid = {
  name: " Test Owner ",
  email: " owner@example.test ",
  password: "test-password-123",
  confirm: "test-password-123",
  businessName: "Test Business 1",
  country: "EG",
};

describe("sign-up schema", () => {
  it("accepts a filled form and trims text", () => {
    const values = signUpSchema.parse(valid);
    expect(toRegisterBody(values, "ar")).toEqual({
      name: "Test Owner",
      email: "owner@example.test",
      password: "test-password-123",
      businessName: "Test Business 1",
      country: "EG",
      locale: "ar",
    });
  });

  it("asks for every field", () => {
    const fields = signUpSchema
      .safeParse(signUpDefaults)
      .error?.issues.map((issue) => issue.path[0]);
    expect(new Set(fields)).toEqual(
      new Set(["name", "email", "password", "businessName", "country"]),
    );
  });

  it("shows a password mismatch on the confirmation", () => {
    const issue = signUpSchema.safeParse({ ...valid, confirm: "something-else-1" }).error
      ?.issues[0];
    expect(issue).toMatchObject({ path: ["confirm"], message: "validation.passwordMismatch" });
  });
});
