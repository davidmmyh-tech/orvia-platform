import { ApiError } from "@orvia/api-client";
import { contentSchemas, localizedTextSchema } from "@orvia/content/schemas";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { contentResolver, describeSchema, emptyFieldErrors, emptyValue, itemTitle, placeContentError, toFormErrors } from "./edit-entry.schema";

/** Every kind of field the editor knows, in one schema (the landing entries use each of them). */
const cardSchema = z.strictObject({
  key: z.string().max(40),
  title: localizedTextSchema(120),
  body: localizedTextSchema(400),
  features: z.array(localizedTextSchema(120)).max(12),
  highlighted: z.boolean().optional(),
});
const sampleSchema = z.strictObject({ title: localizedTextSchema(120), subtitle: localizedTextSchema(400), cards: z.array(cardSchema).max(6) });

const apiError = (errorCode: string, details: { field: string; rule: string }[] = []) =>
  new ApiError(400, errorCode, "test-request-1", details);

describe("describeSchema", () => {
  it("reads every kind of field", () => {
    const node = describeSchema(sampleSchema);
    expect(node.kind).toBe("object");
    if (node.kind !== "object") return;
    const fields = Object.fromEntries(node.fields);
    expect(fields.title).toEqual({ kind: "localized", long: false });
    expect(fields.subtitle).toEqual({ kind: "localized", long: true });

    const cards = fields.cards!;
    expect(cards).toMatchObject({ kind: "array", max: 6 });
    if (cards.kind !== "array" || cards.item.kind !== "object") throw new Error("cards");
    const plan = Object.fromEntries(cards.item.fields);
    expect(plan.key).toEqual({ kind: "text", long: false });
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
    expect(emptyValue(cardSchema)).toEqual({ key: "", title: { en: "", ar: "" }, body: { en: "", ar: "" }, features: [] });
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
