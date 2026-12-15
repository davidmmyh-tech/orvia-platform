import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { renderWithRouter } from "@/test/render";
import { storageUse } from "./limits";
import { StorageIndicator } from "./storage-indicator";

const MB = 1024 * 1024;
const account = (usedBytes: number, limitBytes: number | null) =>
  meAccount({ usage: meUsage({ storage: { usedBytes, limitBytes, unlimited: limitBytes === null, baseBytes: 0 } }) });

describe("storageUse", () => {
  it("says what is left and how full the storage is", () => {
    expect(storageUse(account(12 * MB, 1024 * MB))).toEqual({
      usedBytes: 12 * MB,
      limitBytes: 1024 * MB,
      leftBytes: 1012 * MB,
      percent: 1,
      tone: "default",
    });
    expect(storageUse(account(850 * MB, 1000 * MB))).toMatchObject({ percent: 85, tone: "warn" });
    expect(storageUse(account(1000 * MB, 1000 * MB))).toMatchObject({ leftBytes: 0, percent: 100, tone: "error" });
  });

  it("never reads below nothing left, and a limit of nothing is full", () => {
    // More in use than the limit: after a plan with less storage.
    expect(storageUse(account(1200 * MB, 1000 * MB))).toMatchObject({ leftBytes: 0, percent: 100, tone: "error" });
    expect(storageUse(account(0, 0))).toMatchObject({ leftBytes: 0, percent: 100, tone: "error" });
  });

  it("has no limit to fill when unlimited", () => {
    expect(storageUse(account(5 * MB, null))).toEqual({ usedBytes: 5 * MB, limitBytes: null, leftBytes: null, percent: 0, tone: "default" });
  });
});

describe("StorageIndicator", () => {
  it("names the storage in use and opens the workspace's files", async () => {
    await renderWithRouter(<StorageIndicator account={account(12 * MB, 1024 * MB)} workspaceId="w1" />);
    const link = screen.getByRole("link", { name: "Storage: 12 MB of 1 GB used" });
    expect(link).toHaveAttribute("href", "/w/w1/files");
    expect(link.querySelector('[data-slot="progress-indicator"]')).toHaveStyle({ width: "1%" });
  });

  it("turns to the error tone when nothing is left", async () => {
    await renderWithRouter(<StorageIndicator account={account(1024 * MB, 1024 * MB)} workspaceId="w1" />);
    const link = screen.getByRole("link", { name: "Storage: 1 GB of 1 GB used" });
    expect(link).toHaveClass("text-error");
    expect(link.querySelector('[data-slot="progress-indicator"]')).toHaveAttribute("data-tone", "error");
  });

  it("shows only what is in use when there is no limit", async () => {
    await renderWithRouter(<StorageIndicator account={account(5 * MB, null)} workspaceId="w1" />);
    const link = screen.getByRole("link", { name: "Storage: 5 MB used" });
    expect(link).toHaveTextContent("5 MB");
    expect(link.querySelector('[data-slot="progress"]')).toBeNull();
  });
});
