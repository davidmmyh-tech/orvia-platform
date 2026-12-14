import type { RegisteredRule } from "./retention-rule";

/**
 * The enforcement checks (docs/features/data-retention.md, "Enforcement"): pure, so a test runs
 * them over the real registry and the real schema with no database. A new table cannot ship
 * until someone chose its rule, because `checkRules` reports it.
 */

export interface SchemaField {
  name: string;
  /** The type's name: a scalar (`DateTime`), an enum or a model. */
  type: string;
  optional: boolean;
  list: boolean;
  isId: boolean;
  /** Set on a relation field that holds the foreign key. */
  onDelete?: string;
}

export interface SchemaModel {
  name: string;
  fields: SchemaField[];
}

/** Reads the models of a Prisma schema's text (the files of `prisma/schema`, joined). Enough for the checks; not a full parser. */
export function parseSchema(text: string): SchemaModel[] {
  const models: SchemaModel[] = [];
  for (const block of text.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const fields: SchemaField[] = [];
    const [, modelName = "", body = ""] = block;
    // The file may have Windows line ends.
    for (const line of body.split(/\r?\n/)) {
      const field = /^\s+(\w+)\s+(\w+)(\[\]|\?)?(\s.*)?$/.exec(line);
      if (!field || line.trimStart().startsWith("//")) continue;
      const [, name = "", type = "", , attributes = ""] = field;
      fields.push({
        name,
        type,
        optional: field[3] === "?",
        list: field[3] === "[]",
        isId: /@id\b/.test(attributes),
        onDelete: /onDelete:\s*(\w+)/.exec(attributes)?.[1],
      });
    }
    models.push({ name: modelName, fields });
  }
  return models;
}

export interface CheckOptions {
  /** Models with no rule yet, each with why. A model here must not also have a rule. */
  exempt: Record<string, string>;
  /** Systems outside the database that must each have an `external` rule. */
  requiredSystems: readonly string[];
  /** `YYYY-MM-DD`: a `keep` rule's review date must not be before it. */
  today: string;
}

const ID_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** A reason shorter than this says nothing. */
export const MIN_KEEP_REASON = 40;
export const MIN_EXEMPT_REASON = 20;

/** Every problem with the rules, as sentences. Empty when the registry is sound. */
export function checkRules(rules: readonly RegisteredRule[], schema: readonly SchemaModel[], options: CheckOptions): string[] {
  const problems: string[] = [];
  const models = new Map(schema.map((model) => [model.name, model]));
  const fieldOf = (model: SchemaModel, name: string) => model.fields.find((field) => field.name === name);
  const dateField = (rule: RegisteredRule, model: SchemaModel, name: string) => {
    const field = fieldOf(model, name);
    if (!field) problems.push(`${rule.id}: ${model.name} has no field "${name}".`);
    else if (field.type !== "DateTime") problems.push(`${rule.id}: ${model.name}.${name} is not a date.`);
  };
  const needsId = (rule: RegisteredRule, model: SchemaModel) => {
    if (!fieldOf(model, "id")?.isId) problems.push(`${rule.id}: ${model.name} has no single "id" field, which the runner batches by; use a custom rule.`);
  };

  const seen = new Set<string>();
  for (const rule of rules) {
    if (!ID_PATTERN.test(rule.id)) problems.push(`${rule.id}: the id must be dotted lower case, for example "chat.messages".`);
    if (seen.has(rule.id)) problems.push(`${rule.id}: the id is used twice.`);
    seen.add(rule.id);
    if (!rule.description.trim()) problems.push(`${rule.id}: the description is empty.`);
    if (!rule.module.trim()) problems.push(`${rule.id}: the owning module is missing.`);

    if (rule.kind === "external") {
      if (!rule.system.trim() || !rule.period.trim() || !rule.setBy.trim()) problems.push(`${rule.id}: an external rule names its system, its period and where the period is set.`);
      continue;
    }

    const model = models.get(rule.model);
    if (!model) {
      problems.push(`${rule.id}: there is no model "${rule.model}".`);
      continue;
    }

    switch (rule.kind) {
      case "expire":
        dateField(rule, model, rule.field);
        needsId(rule, model);
        break;
      case "age":
        dateField(rule, model, rule.field);
        needsId(rule, model);
        if (!(rule.days > 0)) problems.push(`${rule.id}: days must be above zero.`);
        for (const key of Object.keys(rule.where ?? {})) if (!fieldOf(model, key)) problems.push(`${rule.id}: "where" names "${key}", which ${model.name} does not have.`);
        break;
      case "withParent": {
        const relation = model.fields.find((field) => field.type === rule.parent && field.onDelete !== undefined);
        if (!models.has(rule.parent)) problems.push(`${rule.id}: there is no parent model "${rule.parent}".`);
        else if (!relation) problems.push(`${rule.id}: ${model.name} has no relation to ${rule.parent}.`);
        else if (relation.onDelete !== "Cascade") problems.push(`${rule.id}: ${model.name}.${relation.name} is onDelete: ${relation.onDelete}, not Cascade, so the rows stay when the parent goes.`);
        break;
      }
      case "anonymise":
        if (rule.fields.length === 0) problems.push(`${rule.id}: no fields to clear.`);
        for (const name of rule.fields) {
          const field = fieldOf(model, name);
          if (!field) problems.push(`${rule.id}: ${model.name} has no field "${name}".`);
          else if (!field.optional) problems.push(`${rule.id}: ${model.name}.${name} is required, so it cannot be cleared.`);
        }
        if (rule.trigger.type === "age") {
          dateField(rule, model, rule.trigger.field);
          needsId(rule, model);
          if (!(rule.trigger.days > 0)) problems.push(`${rule.id}: days must be above zero.`);
        }
        break;
      case "keep":
        if (rule.reason.trim().length < MIN_KEEP_REASON) problems.push(`${rule.id}: the reason to keep needs at least ${MIN_KEEP_REASON} characters.`);
        if (!DATE_PATTERN.test(rule.reviewBy) || Number.isNaN(Date.parse(rule.reviewBy))) problems.push(`${rule.id}: reviewBy must be a date, YYYY-MM-DD.`);
        else if (rule.reviewBy < options.today) problems.push(`${rule.id}: the review date ${rule.reviewBy} has passed. Review the reason and set a new date.`);
        break;
      case "custom":
        for (const name of rule.alsoCovers ?? []) if (!models.has(name)) problems.push(`${rule.id}: alsoCovers names "${name}", which is not a model.`);
        break;
    }
  }

  for (const model of schema) {
    const own = rules.filter((rule) => rule.kind !== "external" && (rule.model === model.name || (rule.kind === "custom" && (rule.alsoCovers ?? []).includes(model.name as never))));
    const exemptReason = options.exempt[model.name];
    if (own.length === 0 && exemptReason === undefined) problems.push(`${model.name}: no retention rule. Add one in its module's retention.ts.`);
    if (own.length > 0 && exemptReason !== undefined) problems.push(`${model.name}: has a rule now, so remove it from the exempt list.`);

    const personal = own.filter((rule) => rule.personalData);
    const onlyKept = personal.length > 0 && own.every((rule) => rule.kind === "keep" && !rule.legalBasis?.trim());
    if (onlyKept) problems.push(`${model.name}: holds personal data and is only kept. Give the keep rule a legalBasis, or add a rule that removes or clears it.`);
  }

  for (const [name, reason] of Object.entries(options.exempt)) {
    if (!models.has(name)) problems.push(`Exempt list: there is no model "${name}".`);
    if (reason.trim().length < MIN_EXEMPT_REASON) problems.push(`Exempt list: ${name} needs a reason of at least ${MIN_EXEMPT_REASON} characters.`);
  }

  for (const system of options.requiredSystems) {
    if (!rules.some((rule) => rule.kind === "external" && rule.system === system)) problems.push(`External system "${system}" has no rule.`);
  }

  return problems;
}
