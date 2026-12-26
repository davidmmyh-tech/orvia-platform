import { describe, expect, it } from "vitest";
import { signUpDefaults, signUpSchema, toRegisterBody } from "./sign-up.schema";

const valid = {
  name: " Test Owner ",
  email: " owner@example.test ",
  password: "test-password-123",
  confirm: "test-password-123",
  businessName: "Test Business 1",
  phone: "",
};

describe("sign-up schema", () => {
  it("accepts a filled form and trims text", () => {
    const values = signUpSchema.parse(valid);
    expect(toRegisterBody(values, "ar")).toEqual({
      name: "Test Owner",
      email: "owner@example.test",
      password: "test-password-123",
      businessName: "Test Business 1",
      locale: "ar",
    });
  });

  it("takes an Egyptian mobile or nothing, and sends it only when typed", () => {
    for (const phone of ["010 1234 5678", "+201012345678", "٠١٠١٢٣٤٥٦٧٨"]) expect(toRegisterBody(signUpSchema.parse({ ...valid, phone }), "en").phone).toBe(phone);
    expect(toRegisterBody(signUpSchema.parse(valid), "en")).not.toHaveProperty("phone");
    for (const phone of ["12345", "02 2345 6789", "+971501234567"]) expect(signUpSchema.safeParse({ ...valid, phone }).error?.issues[0]).toMatchObject({ path: ["phone"], message: "auth.field.phoneInvalid" });
  });

  it("asks for every field but the mobile", () => {
    const fields = signUpSchema
      .safeParse(signUpDefaults)
      .error?.issues.map((issue) => issue.path[0]);
    expect(new Set(fields)).toEqual(
      new Set(["name", "email", "password", "businessName"]),
    );
  });

  it("shows a password mismatch on the confirmation", () => {
    const issue = signUpSchema.safeParse({ ...valid, confirm: "something-else-1" }).error
      ?.issues[0];
    expect(issue).toMatchObject({ path: ["confirm"], message: "validation.passwordMismatch" });
  });
});
