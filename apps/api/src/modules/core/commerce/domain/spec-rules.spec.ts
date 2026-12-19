import { checkSpecValues, choicesOf, specValuesOf } from "./spec-rules";

const specs = [
  { id: "material", type: "text" as const, choices: [] },
  { id: "weight", type: "number" as const, choices: [] },
  { id: "fit", type: "choice" as const, choices: [{ id: "slim", label: { en: "Slim", ar: "" } }, { id: "loose", label: { en: "Loose", ar: "" } }] },
];

describe("a product's values for the store's specs (docs/features/commerce/catalog.md)", () => {
  it("stores each value by its spec's type, and no value where nothing is said", () => {
    expect(checkSpecValues(specs, [{ specId: "material", text: { en: "  Test   cotton " } }, { specId: "weight", number: 250 }, { specId: "fit", choiceId: "slim" }])).toEqual({ stored: { material: { en: "Test cotton", ar: "" }, weight: 250, fit: "slim" } });
    expect(checkSpecValues(specs, [{ specId: "material", text: { en: " " } }, { specId: "weight", number: null }, { specId: "fit", choiceId: null }])).toEqual({ stored: {} });
    // A value of another kind than the spec's is not read at all.
    expect(checkSpecValues(specs, [{ specId: "weight", choiceId: "slim" }])).toEqual({ stored: {} });
  });

  it("refuses a spec the store does not have, one said twice, and a value its spec does not take", () => {
    const rules = (values: Parameters<typeof checkSpecValues>[1]) => {
      const result = checkSpecValues(specs, values);
      return "problems" in result ? result.problems.map((problem) => `${problem.field}:${problem.rule}`) : [];
    };
    expect(rules([{ specId: "nope", number: 1 }])).toEqual(["specs.0:unknown"]);
    expect(rules([{ specId: "weight", number: 1 }, { specId: "weight", number: 2 }])).toEqual(["specs.1:repeated"]);
    expect(rules([{ specId: "fit", choiceId: "huge" }])).toEqual(["specs.0:not_a_choice"]);
    expect(rules([{ specId: "weight", number: Number.POSITIVE_INFINITY }])).toEqual(["specs.0:not_a_number"]);
    expect(rules([{ specId: "material", text: { en: "a".repeat(201) } }])).toEqual(["specs.0:too_long"]);
  });

  it("reads back, in the specs' order, only what its spec still takes", () => {
    const stored = { fit: "slim", weight: 250, material: { en: "Test cotton", ar: "" }, gone: "x" };
    expect(specValuesOf(specs, stored).map((value) => value.specId)).toEqual(["material", "weight", "fit"]);
    // The choice was deleted, the number's spec became a text: neither is shown.
    const changed = [specs[0]!, { ...specs[1]!, type: "text" as const }, { ...specs[2]!, choices: [specs[2]!.choices[1]!] }];
    expect(specValuesOf(changed, stored)).toEqual([{ specId: "material", text: { en: "Test cotton", ar: "" }, number: null, choiceId: null }]);
    expect(specValuesOf(specs, null)).toEqual([]);
  });

  it("reads a spec's choices whatever is stored", () => {
    expect(choicesOf([{ id: "a", label: { en: "A" } }, { label: {} }, "x"])).toEqual([{ id: "a", label: { en: "A", ar: "" } }]);
    expect(choicesOf(null)).toEqual([]);
  });
});
