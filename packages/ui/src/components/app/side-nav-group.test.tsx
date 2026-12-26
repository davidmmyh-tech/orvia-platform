import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SideNavGroup } from "./app-shell";

describe("SideNavGroup", () => {
  it("opens and closes from its heading", () => {
    const onOpenChange = vi.fn();
    render(<SideNavGroup label="Work" open={false} onOpenChange={onOpenChange}><a href="#tasks">Tasks</a></SideNavGroup>);
    const heading = screen.getByRole("button", { name: "Work" });
    expect(heading).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(heading);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("is always open, with nothing to press, when it is not given a way to close", () => {
    render(<SideNavGroup label="Coming soon"><a href="#couriers">Couriers</a></SideNavGroup>);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Coming soon" })).not.toHaveClass("lg:hidden");
  });
});
