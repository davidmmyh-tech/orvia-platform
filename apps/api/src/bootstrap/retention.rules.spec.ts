import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkRules, parseSchema } from "@/infra/retention/check-rules";
import { REQUIRED_EXTERNAL_SYSTEMS, RETENTION_EXEMPT, RETENTION_RULE_LIST } from "./retention.rules";

/**
 * The enforcement test (docs/features/data-retention.md): the real registry against the real
 * schema. It fails when a model has no rule, a rule points at something that is not there, or a
 * `keep` rule's review date has passed. That last check reads today's date on purpose.
 */
describe("the retention registry", () => {
  const folder = resolve(__dirname, "../../prisma/schema");
  const schema = parseSchema(readdirSync(folder).filter((file) => file.endsWith(".prisma")).map((file) => readFileSync(resolve(folder, file), "utf8")).join("\n"));

  it("reads the schema", () => {
    expect(schema.length).toBeGreaterThan(40);
    expect(schema.map((model) => model.name)).toContain("RetentionRun");
  });

  it("covers every model, and every rule is sound", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(checkRules(RETENTION_RULE_LIST, schema, { exempt: RETENTION_EXEMPT, requiredSystems: REQUIRED_EXTERNAL_SYSTEMS, today })).toEqual([]);
  });
});
