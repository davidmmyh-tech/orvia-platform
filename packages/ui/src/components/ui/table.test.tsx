import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  Table,
  TableAction,
  TableBody,
  TableBulkBar,
  TableEmpty,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
  TableSortHead,
} from "./table";

describe("Table", () => {
  it("names a row by its row header", () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableRowHeader>Clay & Co</TableRowHeader>
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(screen.getByRole("rowheader", { name: "Clay & Co" })).toBeInTheDocument();
  });

  it("marks a selected row", () => {
    render(
      <Table>
        <TableBody>
          <TableRow selected>
            <TableRowHeader>Gift guide</TableRowHeader>
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(screen.getByRole("row")).toHaveAttribute("data-state", "selected");
  });

  it("gives a sortable column its order and sorts on click", () => {
    const onSort = vi.fn();
    render(
      <Table density="compact">
        <TableHeader>
          <TableRow>
            <TableSortHead direction="descending" onSort={onSort}>
              Date
            </TableSortHead>
          </TableRow>
        </TableHeader>
      </Table>,
    );
    expect(screen.getByRole("columnheader")).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(screen.getByRole("button", { name: "Date" }));
    expect(onSort).toHaveBeenCalledOnce();
  });

  it("labels icon actions", () => {
    render(
      <TableAction label="Suspend" tone="negative">
        <svg />
      </TableAction>,
    );
    const button = screen.getByRole("button", { name: "Suspend" });
    expect(button).toHaveAttribute("title", "Suspend");
    expect(button).toHaveAttribute("type", "button");
  });

  it("shows the empty state across every column", () => {
    render(
      <Table>
        <TableBody>
          <TableEmpty colSpan={3} title="No orders yet" description="Orders show up here." />
        </TableBody>
      </Table>,
    );
    expect(screen.getByText("No orders yet").closest("td")).toHaveAttribute("colspan", "3");
  });

  it("draws one placeholder row per requested row", () => {
    render(
      <Table aria-busy>
        <TableBody>
          <TableLoadingRows rows={3} columns={2} />
        </TableBody>
      </Table>,
    );
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });

  it("tints the bulk bar only while rows are selected", () => {
    const { rerender } = render(<TableBulkBar selectedCount={0} label="Select rows" />);
    expect(screen.getByText("Select rows").parentElement).toHaveAttribute("data-state", "idle");
    rerender(<TableBulkBar selectedCount={2} label="2 selected" />);
    expect(screen.getByText("2 selected").parentElement).toHaveAttribute("data-state", "active");
  });
});
