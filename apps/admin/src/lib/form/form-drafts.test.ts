import { afterEach, describe, expect, it } from "vitest";
import { readFormDraft, withoutSensitive, writeFormDraft } from "./form-drafts";

describe("form drafts", () => {
  afterEach(() => window.localStorage.clear());

  it("never stores a sensitive-looking field, at any depth", () => {
    const values = {
      title: "Spring launch",
      password: "secret-1",
      confirm: "secret-1",
      setupToken: "t",
      newPassword: "x",
      apiSecret: "y",
      owner: { name: "Test Owner", pin: "1234" },
    };
    expect(withoutSensitive(values)).toEqual({ title: "Spring launch", owner: { name: "Test Owner" } });

    writeFormDraft("campaign", values);
    expect(window.localStorage.getItem("orvia-admin-draft:campaign")).not.toMatch(/secret|1234/);
    expect(readFormDraft("campaign")).toEqual({ title: "Spring launch", owner: { name: "Test Owner" } });
  });

  it("ignores a damaged draft", () => {
    window.localStorage.setItem("orvia-admin-draft:campaign", "{not json");
    expect(readFormDraft("campaign")).toBeUndefined();
  });
});
