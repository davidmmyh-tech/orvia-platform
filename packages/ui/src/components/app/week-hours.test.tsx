import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { WeekDays } from "../../lib/week-hours";
import { renderWithI18n } from "../../test/render";
import { WeekHours } from "./week-hours";

const DAYS: WeekDays = { "0": [{ from: "18:00", to: "10:00" }], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] };

describe("WeekHours", () => {
  it("lists each day from Saturday and opens one at a time; the open day says its problem", () => {
    const onEdit = vi.fn();
    const { unmount } = renderWithI18n(<WeekHours days={DAYS} editing={null} problem={null} canEdit onEdit={onEdit} onChange={vi.fn()} onDone={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Saturday");
    fireEvent.click(screen.getByRole("button", { name: "Edit Sunday" }));
    expect(onEdit).toHaveBeenCalledWith("0");

    unmount();
    renderWithI18n(<WeekHours days={DAYS} editing="0" problem="ends_before_start" canEdit onEdit={onEdit} onChange={vi.fn()} onDone={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The end must be after the start.");
    expect(screen.getByRole("button", { name: "Edit Monday" })).toBeDisabled();
  });

  it("shows the hours with nothing to change when it cannot be edited", () => {
    renderWithI18n(<WeekHours days={DAYS} editing={null} problem={null} canEdit={false} noneLabel="No chat" onEdit={vi.fn()} onChange={vi.fn()} onDone={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByText("No chat")).toHaveLength(6);
  });
});
