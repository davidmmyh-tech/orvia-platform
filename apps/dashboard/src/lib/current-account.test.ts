import { describe, expect, it } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { currentAccountId, currentWorkspaceId } from "./current-account";
import type { Me } from "./session";

const account = (id: string, role: "owner" | "admin" | "member") => meAccount({ id, role });

const me: Me = {
  user: {
    id: "u1",
    email: "owner@example.test",
    name: "Test Owner",
    phone: null,
    locale: "en",
    emailSuppressed: false,
    recoveryRequestWaiting: false,
  },
  accounts: [
    account("a-member", "member"),
    account("a-admin", "admin"),
    account("a-owner", "owner"),
  ],
  workspaces: [
    { id: "w1", accountId: "a-member", name: "Test Business 1", locked: false },
    { id: "w2", accountId: "a-admin", name: "Test Business 2", locked: false },
    { id: "w3", accountId: "a-owner", name: "Test Business 3", locked: false },
  ],
};

describe("currentAccountId", () => {
  it("follows the account in the path, else the current workspace's", () => {
    expect(currentAccountId(me, "/accounts/a-member/members", "w2")).toBe("a-member");
    expect(currentAccountId(me, "/w/w1")).toBe("a-member");
    expect(currentAccountId(me, "/settings/profile", "w2")).toBe("a-admin");
  });

  it("falls back to the account the user owns, then one they manage, never an unknown one", () => {
    expect(currentAccountId(me, "/settings/profile")).toBe("a-owner");
    expect(currentAccountId(me, "/accounts/someone-else/members")).toBe("a-owner");
    expect(currentAccountId({ ...me, accounts: me.accounts.slice(0, 2) }, "/")).toBe("a-admin");
    expect(currentAccountId({ ...me, accounts: [], workspaces: [] }, "/")).toBeNull();
  });
});

describe("currentWorkspaceId", () => {
  it("is the path's workspace, else the last opened, only when the user can open it", () => {
    expect(currentWorkspaceId(me, "/w/w2/calendar", "w1")).toBe("w2");
    expect(currentWorkspaceId(me, "/settings/profile", "w1")).toBe("w1");
    expect(currentWorkspaceId(me, "/w/w9", "w8")).toBeNull();
    expect(currentWorkspaceId(me, "/settings/profile")).toBeNull();
  });
});
