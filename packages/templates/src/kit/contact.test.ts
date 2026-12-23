import { describe, expect, it } from "vitest";
import { contactBody, contactProblems, problemsFromApi } from "./contact.ts";

const INPUT = { kind: "question", body: "Do you ship to Aswan?", name: "", email: "shopper-1@example.test", phone: "" };

describe("contactProblems", () => {
  it("takes a message with a kind, words and a way to answer", () => {
    expect(contactProblems(INPUT, "EG")).toEqual([]);
    expect(contactProblems({ ...INPUT, email: "", phone: "0100 000 0001" }, "EG")).toEqual([]);
  });

  it("says what is missing or wrong, field by field", () => {
    expect(contactProblems({ kind: "", body: " ", name: "", email: "", phone: "" }, "EG")).toEqual([
      { field: "kind", rule: "required" },
      { field: "body", rule: "required" },
      { field: "email", rule: "required" },
    ]);
    expect(contactProblems({ ...INPUT, kind: "spam", email: "not an address", phone: "12345" }, "EG")).toEqual([
      { field: "kind", rule: "required" },
      { field: "email", rule: "invalid" },
      { field: "phone", rule: "invalid" },
    ]);
  });
});

describe("contactBody", () => {
  it("leaves out what is empty, trims, and says the page's language", () => {
    expect(contactBody({ ...INPUT, name: "  Test Shopper ", body: "  Hello  " }, "ar")).toEqual({ kind: "question", body: "Hello", name: "Test Shopper", email: "shopper-1@example.test", language: "ar" });
  });
});

describe("problemsFromApi", () => {
  it("reads the API's refused fields and ignores anything else", () => {
    expect(problemsFromApi([{ field: "phone", rule: "invalid" }, { field: "email", rule: "required" }, { field: "language", rule: "in" }])).toEqual([
      { field: "phone", rule: "invalid" },
      { field: "email", rule: "required" },
    ]);
    expect(problemsFromApi(undefined)).toEqual([]);
  });
});
