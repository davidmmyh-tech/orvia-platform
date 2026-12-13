import { checkRules, parseSchema } from "./check-rules";
import { age, anonymise, custom, expire, external, keep, moduleRules, type RetentionRule, withParent } from "./retention-rule";

const schema = parseSchema(`
model Parent {
  id        String   @id @default(uuid()) @db.Uuid
  name      String
  children  Child[]
  loose     Loose[]
}

/// A child of Parent.
model Child {
  id        String    @id @default(uuid()) @db.Uuid
  parentId  String    @map("parent_id") @db.Uuid
  note      String?
  title     String
  createdAt DateTime  @map("created_at")
  expiresAt DateTime? @map("expires_at")

  parent Parent @relation(fields: [parentId], references: [id], onDelete: Cascade)

  @@index([parentId])
  @@map("children")
}

model Loose {
  parentId String  @map("parent_id") @db.Uuid
  slot     String
  parent   Parent? @relation(fields: [parentId], references: [id], onDelete: SetNull)

  @@id([parentId, slot])
}
`);

const KEEP_REASON = "Kept as the record of what was configured, for support.";
// Rules never spread Record<ModelName, …>: the tiny schema above has its own model names.
const as = (rule: object) => rule as RetentionRule;
const sound: RetentionRule[] = [
  as(keep({ id: "test.parents", model: "Parent" as never, personalData: false, description: "Parents are kept.", reason: KEEP_REASON, reviewBy: "2027-06-01" })),
  as(age({ id: "test.children", model: "Child" as never, personalData: true, description: "Children go after 30 days.", field: "createdAt", days: 30 })),
  as(custom({ id: "test.loose", model: "Loose" as never, personalData: false, description: "Loose rows are handled by hand.", run: async () => ({ rowsDeleted: 0, rowsAnonymised: 0 }) })),
];
const options = { exempt: {}, requiredSystems: [], today: "2026-12-13" };
const check = (rules: RetentionRule[], over: Partial<typeof options> = {}) => checkRules(moduleRules("test", rules), schema, { ...options, ...over });
const withRule = (rule: object) => check([...sound, as(rule)]);

describe("parseSchema", () => {
  it("reads models, their fields, ids and cascade rules", () => {
    expect(schema.map((model) => model.name)).toEqual(["Parent", "Child", "Loose"]);
    const [parent, child] = schema as [(typeof schema)[number], (typeof schema)[number]];
    expect(child.fields.map((field) => field.name)).toEqual(["id", "parentId", "note", "title", "createdAt", "expiresAt", "parent"]);
    expect(child.fields.find((field) => field.name === "id")).toMatchObject({ isId: true, type: "String", optional: false });
    expect(child.fields.find((field) => field.name === "note")).toMatchObject({ optional: true });
    expect(child.fields.find((field) => field.name === "parent")).toMatchObject({ type: "Parent", onDelete: "Cascade" });
    expect(parent.fields.find((field) => field.name === "children")).toMatchObject({ list: true });
  });
});

describe("checkRules", () => {
  it("passes a sound registry", () => {
    expect(check(sound)).toEqual([]);
  });

  it("reports a model with no rule, unless it is exempt with a reason", () => {
    expect(check(sound.slice(0, 2))).toEqual(["Loose: no retention rule. Add one in its module's retention.ts."]);
    expect(check(sound.slice(0, 2), { exempt: { Loose: "Its rule arrives with the next part." } })).toEqual([]);
    expect(check(sound.slice(0, 2), { exempt: { Loose: "later" } })).toEqual(["Exempt list: Loose needs a reason of at least 20 characters."]);
  });

  it("reports an exempt model that has a rule, or does not exist", () => {
    expect(check(sound, { exempt: { Loose: "Its rule arrives with the next part.", Gone: "Its rule arrives with the next part." } })).toEqual([
      "Loose: has a rule now, so remove it from the exempt list.",
      'Exempt list: there is no model "Gone".',
    ]);
  });

  it("reports ids used twice or badly formed", () => {
    expect(withRule(expire({ id: "test.children", model: "Child" as never, personalData: false, description: "Again.", field: "expiresAt" }))).toContain("test.children: the id is used twice.");
    expect(withRule(expire({ id: "Children", model: "Child" as never, personalData: false, description: "Bad id.", field: "expiresAt" }))).toContain(
      'Children: the id must be dotted lower case, for example "chat.messages".',
    );
  });

  it("reports rules that point at things that do not exist", () => {
    expect(withRule(expire({ id: "test.x", model: "Nothing" as never, personalData: false, description: "No model.", field: "expiresAt" }))).toEqual(['test.x: there is no model "Nothing".']);
    expect(withRule(expire({ id: "test.x", model: "Child" as never, personalData: false, description: "No field.", field: "endsAt" }))).toEqual(['test.x: Child has no field "endsAt".']);
    expect(withRule(expire({ id: "test.x", model: "Child" as never, personalData: false, description: "Not a date.", field: "title" }))).toEqual(["test.x: Child.title is not a date."]);
    expect(withRule(age({ id: "test.x", model: "Child" as never, personalData: false, description: "Bad where.", field: "createdAt", days: 5, where: { colour: "red" } }))).toEqual([
      'test.x: "where" names "colour", which Child does not have.',
    ]);
    expect(withRule(age({ id: "test.x", model: "Child" as never, personalData: false, description: "No days.", field: "createdAt", days: 0 }))).toEqual(["test.x: days must be above zero."]);
  });

  it("reports a rule the runner cannot batch: no single id", () => {
    expect(withRule(age({ id: "test.x", model: "Loose" as never, personalData: false, description: "Composite id.", field: "slot", days: 5 }))).toEqual([
      "test.x: Loose.slot is not a date.",
      'test.x: Loose has no single "id" field, which the runner batches by; use a custom rule.',
    ]);
  });

  it("checks withParent against the schema's cascade rule", () => {
    expect(withRule(withParent({ id: "test.x", model: "Child" as never, parent: "Parent" as never, personalData: false, description: "With the parent." }))).toEqual([]);
    expect(withRule(withParent({ id: "test.x", model: "Loose" as never, parent: "Parent" as never, personalData: false, description: "Not cascading." }))).toEqual([
      "test.x: Loose.parent is onDelete: SetNull, not Cascade, so the rows stay when the parent goes.",
    ]);
    expect(withRule(withParent({ id: "test.x", model: "Parent" as never, parent: "Child" as never, personalData: false, description: "Wrong way round." }))).toEqual([
      "test.x: Parent has no relation to Child.",
    ]);
  });

  it("an anonymise rule clears only fields that exist and can be empty", () => {
    expect(withRule(anonymise({ id: "test.x", model: "Child" as never, personalData: true, description: "Clears the note.", fields: ["note"], trigger: { type: "account-deleted" } }))).toEqual([]);
    expect(
      withRule(anonymise({ id: "test.x", model: "Child" as never, personalData: true, description: "Clears.", fields: ["title", "gone"], trigger: { type: "age", field: "createdAt", days: 10 } })),
    ).toEqual(["test.x: Child.title is required, so it cannot be cleared.", 'test.x: Child has no field "gone".']);
  });

  it("a keep rule needs a real reason and a review date that has not passed", () => {
    const kept = (over: object) => check([as(keep({ id: "test.parents", model: "Parent" as never, personalData: false, description: "Kept.", reason: KEEP_REASON, reviewBy: "2027-06-01", ...over })), ...sound.slice(1)]);
    expect(kept({ reason: "History." })).toEqual(["test.parents: the reason to keep needs at least 40 characters."]);
    expect(kept({ reviewBy: "2026-12-12" })).toEqual(["test.parents: the review date 2026-12-12 has passed. Review the reason and set a new date."]);
    expect(kept({ reviewBy: "2026-12-13" })).toEqual([]);
    expect(kept({ reviewBy: "next year" })).toEqual(["test.parents: reviewBy must be a date, YYYY-MM-DD."]);
  });

  it("personal data is never only kept, unless a law says so", () => {
    const kept = (over: object) => check([as(keep({ id: "test.parents", model: "Parent" as never, personalData: true, description: "Kept.", reason: KEEP_REASON, reviewBy: "2027-06-01", ...over })), ...sound.slice(1)]);
    expect(kept({})).toEqual(["Parent: holds personal data and is only kept. Give the keep rule a legalBasis, or add a rule that removes or clears it."]);
    expect(kept({ legalBasis: "Accounting law: records of payments." })).toEqual([]);
  });

  it("reads a schema with Windows line ends the same", () => {
    const text = "model Loose {\n  id String @id @default(uuid())\n  expiresAt DateTime @map(\"expires_at\")\n}\n";
    expect(parseSchema(text.replace(/\n/g, "\r\n"))).toEqual(parseSchema(text));
    expect(parseSchema(text)[0]?.fields.map((field) => field.name)).toEqual(["id", "expiresAt"]);
  });

  it("a custom rule can cover other models too, when they exist", () => {
    const purge = (alsoCovers: string[]) => as(custom({ id: "test.loose", model: "Loose" as never, alsoCovers: alsoCovers as never, personalData: false, description: "By hand.", run: async () => ({ rowsDeleted: 0, rowsAnonymised: 0 }) }));
    expect(check([sound[0]!, purge(["Child"])])).toEqual([]);
    expect(check([...sound.slice(0, 2), purge(["Gone"])])).toEqual(['test.loose: alsoCovers names "Gone", which is not a model.']);
  });

  it("each required outside system has an external rule", () => {
    expect(check(sound, { requiredSystems: ["backups"] as never })).toEqual(['External system "backups" has no rule.']);
    expect(check([...sound, external({ id: "test.backups", system: "backups", personalData: true, description: "Backups are pruned.", period: "30 days", setBy: "backup.sh" })], { requiredSystems: ["backups"] as never })).toEqual([]);
    expect(check([...sound, external({ id: "test.backups", system: "backups", personalData: true, description: "Backups are pruned.", period: "", setBy: "backup.sh" })])).toEqual([
      "test.backups: an external rule names its system, its period and where the period is set.",
    ]);
  });
});
