import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithApp } from "@/test/render";
import { firstName, partOfDay } from "./home-rules";
import { WorkspaceHomePage } from "./workspace-home.page";

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe("home rules", () => {
  it("names the part of the day", () => {
    expect([4, 5, 11, 12, 17, 18, 23].map(partOfDay)).toEqual(["evening", "morning", "morning", "afternoon", "afternoon", "evening", "evening"]);
  });

  it("greets by the first name", () => {
    expect(firstName("  Sara Ahmed ")).toBe("Sara");
    expect(firstName("")).toBe("");
  });
});

/** workspace-home.md */
describe("WorkspaceHomePage", () => {
  it("greets the person, says the day and the workspace, and lays out the parts it is given", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 22, 9, 30));
    renderWithApp(<WorkspaceHomePage name="Nile Shop" userName="Sara Ahmed" parts={{ actions: <button type="button">act</button>, needsYou: <p>needs you</p>, store: <p>store</p>, comingUp: <p>coming up</p> }} />);
    expect(screen.getByRole("heading", { level: 1, name: "Good morning, Sara" })).toBeInTheDocument();
    expect(screen.getByText("Tuesday, December 22 · Nile Shop")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "act" })).toBeInTheDocument();
    for (const text of ["needs you", "store", "coming up"]) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("greets without a name, and shows only the greeting with no parts", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 22, 20, 0));
    const { container } = renderWithApp(<WorkspaceHomePage name="Nile Shop" userName="" parts={{}} />);
    expect(screen.getByRole("heading", { level: 1, name: "Good evening" })).toBeInTheDocument();
    expect(container.querySelectorAll(".grid")).toHaveLength(0);
  });

  it("speaks Egyptian Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 22, 9, 30));
    renderWithApp(<WorkspaceHomePage name="Nile Shop" userName="Sara" parts={{}} />);
    expect(screen.getByRole("heading", { level: 1, name: "صباح الخير يا Sara" })).toBeInTheDocument();
  });
});
