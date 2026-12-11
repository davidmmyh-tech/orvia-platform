import { ApiError } from "@orvia/api-client";
import { contentSchemas, pricingPlanSchema } from "@orvia/content/schemas";
import { describe, expect, it } from "vitest";
import { contentResolver, describeSchema, emptyFieldErrors, emptyValue, itemTitle, placeContentError, toFormErrors } from "./edit-entry.schema";

const apiError = (errorCode: string, details: { field: string; rule: string }[] = []) =>
  new ApiError(400, errorCode, "test-request-1", details);

describe("describeSchema", () => {
  it("reads every kind of field from the pricing schema", () => {
    const node = describeSchema(contentSchemas.pricing);
    expect(node.kind).toBe("object");
    if (node.kind !== "object") return;
    const fields = Object.fromEntries(node.fields);
    expect(fields.title).toEqual({ kind: "localized", long: false });
    expect(fields.subtitle).toEqual({ kind: "localized", long: true });

    const plans = fields.plans!;
    expect(plans).toMatchObject({ kind: "array", max: 6 });
    if (plans.kind !== "array" || plans.item.kind !== "object") throw new Error("plans");
    const plan = Object.fromEntries(plans.item.fields);
    expect(plan.id).toEqual({ kind: "text", long: false });
    expect(plan.price).toEqual({ kind: "number" });
    expect(plan.currency).toEqual({ kind: "fixed" });
    expect(plan.highlighted).toEqual({ kind: "boolean" });
    expect(plan.features).toMatchObject({ kind: "array", item: { kind: "localized" }, max: 12 });
  });

  it("reads enums with their options", () => {
    const node = describeSchema(contentSchemas.landing);
    if (node.kind !== "object") throw new Error("landing");
    const team = Object.fromEntries(node.fields).team;
    if (team?.kind !== "object") throw new Error("team");
    const agents = Object.fromEntries(team.fields).agents;
    if (agents?.kind !== "array" || agents.item.kind !== "object") throw new Error("agents");
    expect(Object.fromEntries(agents.item.fields).id).toEqual({
      kind: "enum",
      options: ["strategist", "copywriter", "designer", "web-builder", "social", "analyst"],
    });
  });
});

describe("emptyValue", () => {
  it("builds a blank list item, leaving optional fields out", () => {
    expect(emptyValue(pricingPlanSchema)).toEqual({
      id: "",
      name: { en: "", ar: "" },
      price: 0,
      currency: "USD",
      period: { en: "", ar: "" },
      description: { en: "", ar: "" },
      features: [],
      cta: { en: "", ar: "" },
    });
  });
});

describe("errors", () => {
  it("nests field errors for the form", () => {
    expect(
      toFormErrors([
        { path: "plans.0.name.ar", message: "validation.required" },
        { path: "title.en", message: "validation.tooLong" },
      ]),
    ).toEqual({
      plans: { 0: { name: { ar: { type: "validate", message: "validation.required" } } } },
      title: { en: { type: "validate", message: "validation.tooLong" } },
    });
  });

  it("validates with the entry's schema: drafts may be empty, not too long", async () => {
    const resolve = contentResolver("contact");
    const base = { title: { en: "", ar: "" }, subtitle: { en: "", ar: "" }, channels: [], note: { en: "", ar: "" } };
    expect((await resolve(base, undefined, {} as never)).errors).toEqual({});
    const long = await resolve({ ...base, title: { en: "x".repeat(121), ar: "" } }, undefined, {} as never);
    expect(long.errors).toEqual({ title: { en: { type: "validate", message: "validation.tooLong" } } });
  });

  it("lists the empty fields that block publishing", () => {
    expect(emptyFieldErrors({ title: { en: "Title", ar: "" } })).toEqual([{ path: "title.ar", message: "validation.required" }]);
  });

  it("places API field errors under their fields, anything else on the form", () => {
    expect(placeContentError(apiError("validation_failed", [{ field: "title.ar", rule: "required" }]))).toEqual({
      fields: [{ path: "title.ar", message: "validation.required" }],
      root: null,
    });
    expect(placeContentError(apiError("content_draft_conflict"))).toEqual({ fields: [], root: "error.content_draft_conflict" });
    expect(placeContentError(new TypeError("offline"))).toEqual({ fields: [], root: "error.unknown" });
  });
});

describe("itemTitle", () => {
  const channel = describeSchema(contentSchemas.contact);
  const item = channel.kind === "object" ? Object.fromEntries(channel.fields).channels! : null;
  const node = item?.kind === "array" ? item.item : null;

  it("uses the first filled localized field, in the reader's language", () => {
    const value = { label: { en: "Email", ar: "البريد" }, value: { en: "hi@x.co", ar: "" } };
    expect(itemTitle(node!, value, "en")).toBe("Email");
    expect(itemTitle(node!, value, "ar")).toBe("البريد");
  });

  it("falls back to the other language, then the next field, then null", () => {
    expect(itemTitle(node!, { label: { en: "", ar: "البريد" }, value: { en: "", ar: "" } }, "en")).toBe("البريد");
    expect(itemTitle(node!, { label: { en: " ", ar: "" }, value: { en: "hi@x.co", ar: "" } }, "ar")).toBe("hi@x.co");
    expect(itemTitle(node!, { label: { en: "", ar: "" }, value: { en: "", ar: "" } }, "en")).toBeNull();
  });

  it("reads a list of plain localized texts", () => {
    expect(itemTitle({ kind: "localized", long: false }, { en: "Unlimited edits", ar: "" }, "en")).toBe("Unlimited edits");
  });
});
