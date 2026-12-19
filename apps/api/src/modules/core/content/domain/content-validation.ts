/**
 * Checks an entry's content against its schema in `@orvistra/content`: loosely for a draft, fully before
 * a publish. Problems come back as rule keys the apps translate.
 */
import { HttpStatus } from "@nestjs/common";
import { type ContentKey, type ContentOf, contentSchemas, emptyStringPaths } from "@orvistra/content/schemas";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { ErrorDetail } from "@/common/errors/error-response";

/** zod issue codes, renamed to the rule keys the apps translate. */
function ruleOf(code: string, origin?: string): string {
  if (code === "too_big") return origin === "array" ? "tooMany" : "tooLong";
  if (code === "unrecognized_keys") return "unknownField";
  return "invalid";
}

/**
 * Checks content against its entry's schema (a save). Field paths are relative to the
 * content: `hero.headline.ar`. Throws `validation_failed` with every invalid field.
 */
export function parseContent<K extends ContentKey>(key: K, content: unknown): ContentOf<K> {
  const result = contentSchemas[key].safeParse(content);
  if (result.success) return result.data as ContentOf<K>;
  const details: ErrorDetail[] = result.error.issues.flatMap((issue) => {
    const base = issue.path.map(String);
    if (issue.code === "unrecognized_keys") return issue.keys.map((name) => ({ field: [...base, name].join("."), rule: "unknownField" }));
    return [{ field: base.join("."), rule: ruleOf(issue.code, "origin" in issue ? String(issue.origin) : undefined) }];
  });
  throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Content does not match its schema", details);
}

/** Publishing also needs every string filled: both languages, every link. */
export function assertPublishable<K extends ContentKey>(key: K, content: unknown): ContentOf<K> {
  const parsed = parseContent(key, content);
  const empty = emptyStringPaths(parsed);
  if (empty.length > 0) {
    throw new AppException(
      ErrorCode.validation_failed,
      HttpStatus.BAD_REQUEST,
      "Content has empty fields",
      empty.map((field) => ({ field, rule: "required" })),
    );
  }
  return parsed;
}
