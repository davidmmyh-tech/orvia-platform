import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "../../test/render";
import { CommandSearch, type SearchGroup } from "./command-search";

const groups = (onSelect = vi.fn()): SearchGroup[] => [
  { heading: "Pages", entries: [
    { id: "orders", label: "Orders", keywords: ["الطلبات"], onSelect },
    { id: "files", label: "Files", keywords: ["الملفات"], onSelect },
  ] },
  { heading: "Sections", entries: [{ id: "analytics.posts", label: "Posts", hint: "Analytics", onSelect }] },
];

const show = (list: SearchGroup[], locale: "en" | "ar" = "en") => renderWithI18n(<CommandSearch groups={list} recentKey="test.search" />, locale);

describe("CommandSearch", () => {
  afterEach(() => window.localStorage.clear());

  it("opens with Ctrl+K, finds an entry by its name in either language, and goes there", () => {
    const onSelect = vi.fn();
    show(groups(onSelect));
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const dialog = screen.getByRole("dialog", { name: "Search the app" });
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "الطلب" } });
    expect(within(dialog).getAllByRole("option").map((option) => option.textContent)).toEqual(["Orders"]);
    fireEvent.click(within(dialog).getByRole("option", { name: "Orders" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens from its button and with /, says when nothing matches, and offers what was chosen last first", () => {
    show(groups());
    fireEvent.click(screen.getByRole("button", { name: /Search/ }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("option", { name: "Files" }));
    fireEvent.keyDown(document.body, { key: "/" });
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("group", { name: "Recent" })).toHaveTextContent("Files");
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "zzz" } });
    expect(within(dialog).getByText("Nothing matches that.")).toBeInTheDocument();
  });

  it("does not offer a recent entry the app no longer hands it", () => {
    window.localStorage.setItem("test.search", JSON.stringify(["gone", "files"]));
    show(groups());
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(within(screen.getByRole("group", { name: "Recent" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["Files"]);
  });

  it("speaks Arabic", () => {
    show(groups(), "ar");
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: "دوّر في التطبيق" })).toBeInTheDocument();
  });
});
