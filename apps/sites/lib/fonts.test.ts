import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/** The API's list of fonts a store may choose, read from its source: this app hosts exactly those. */
const listed = [...readFileSync(resolve(__dirname, "../../api/src/modules/core/brand/domain/brand-rules.ts"), "utf8").matchAll(/^ {2}"([A-Za-z0-9 ]+)",$/gm)].map((match) => match[1]!);
const declared = readFileSync(resolve(__dirname, "../app/fonts.ts"), "utf8");

describe("the fonts this app hosts", () => {
  it("are the platform's list, each in the two weights a page uses, under the name the list gives", () => {
    expect(listed.length).toBeGreaterThan(5);
    for (const name of listed) {
      const folder = name.toLowerCase().replaceAll(" ", "-");
      for (const weight of ["400", "700"]) {
        expect(declared, name).toContain(`import "@fontsource/${folder}/${weight}.css";`);
        // The family a page asks for by name is the family the file declares.
        expect(readFileSync(resolve(__dirname, `../node_modules/@fontsource/${folder}/${weight}.css`), "utf8"), name).toContain(`font-family: '${name}'`);
      }
    }
    expect(declared.match(/^import /gm)).toHaveLength(listed.length * 2);
  });
});
