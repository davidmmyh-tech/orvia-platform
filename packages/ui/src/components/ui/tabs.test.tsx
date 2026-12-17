import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

describe("Tabs", () => {
  it("shows the chosen part only, and says which tab is chosen", () => {
    const onChange = vi.fn();
    render(
      <Tabs value="posts" onValueChange={onChange}>
        <TabsList aria-label="Parts">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="posts">Posts</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">The overview</TabsContent>
        <TabsContent value="posts">The posts</TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole("tablist", { name: "Parts" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Posts" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("The posts");
    expect(screen.queryByText("The overview")).not.toBeInTheDocument();
    // The sheet's tab: 44px tall, the chosen one underlined in blue.
    expect(screen.getByRole("tab", { name: "Posts" })).toHaveClass("min-h-11", "data-[state=active]:border-primary");

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Overview" }), { button: 0 });
    expect(onChange).toHaveBeenCalledWith("overview");
  });
});
