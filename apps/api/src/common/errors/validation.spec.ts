import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Type } from "class-transformer";
import { IsDefined, IsString, ValidateNested } from "class-validator";
import { createValidationPipe } from "./validation";

class PartDto {
  @IsString()
  text!: string;
}

class WholeDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => PartDto)
  part!: PartDto;
}

/** Every source file under src: `pnpm test` runs in apps/api. */
const SOURCES = readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".ts") && !path.endsWith(".spec.ts"))
  .map((path) => join("src", path));

/** The decorators of each property that holds a checked part, with where it is. */
function nestedProperties(path: string): { at: string; code: string }[] {
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  return lines.flatMap((line, index) => {
    if (!line.includes("@ValidateNested")) return [];
    let first = index;
    while (first > 0 && !/^\s*$|[;{]\s*$/.test(lines[first - 1]!)) first--;
    let last = index;
    while (last < lines.length - 1 && !/;\s*$/.test(lines[last]!)) last++;
    return [{ at: `${path}:${String(index + 1)}`, code: lines.slice(first, last + 1).join("\n") }];
  });
}

describe("a body with parts of its own", () => {
  it("is refused by the field's name when a part is missing or null", async () => {
    const pipe = createValidationPipe();
    for (const body of [{}, { part: null }]) {
      await expect(pipe.transform(body, { type: "body", metatype: WholeDto })).rejects.toMatchObject({ errorCode: "validation_failed", details: expect.arrayContaining([{ field: "part", rule: "isDefined" }]) });
    }
  });

  // `@ValidateNested` says nothing about a part that is not there: without one of these, a missing part reaches the service and answers 500.
  it("says of every part whether it may be left out", () => {
    const parts = SOURCES.flatMap(nestedProperties);
    expect(parts.length).toBeGreaterThan(20);
    expect(parts.filter(({ code }) => !/@(IsDefined|IsOptional|IsArray|ArrayMinSize|ValidateIf)\(/.test(code)).map(({ at }) => at)).toEqual([]);
  });
});
