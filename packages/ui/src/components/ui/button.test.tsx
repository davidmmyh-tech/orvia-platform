import { act, fireEvent, render, screen } from "@testing-library/react";
import { Plus } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { Button, MIN_BUSY_MS } from "./button";

describe("Button loading", () => {
  it("cannot be pressed, says it is busy and shows a spinner", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        <Plus data-testid="icon" />
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector("[data-slot=button-spinner]")).not.toBeNull();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("shows the spinner in place of the button's own icon", () => {
    render(
      <Button loading>
        <Plus data-testid="icon" />
        Save
      </Button>,
    );
    const button = screen.getByRole("button");
    // CSS does it: while busy the button's own icon is hidden, and only the spinner turns.
    expect(button.className).toContain("aria-busy:not-data-spin-icon:[&>svg:not([data-slot=button-spinner])]:hidden");
    expect(button.className).toContain("[&>[data-slot=button-spinner]]:animate-spin");
    expect(button).not.toHaveAttribute("data-spin-icon");
    expect(button.querySelector("[data-slot=button-spinner]")).not.toBeNull();
  });

  it("with spinIcon, turns the button's own icon and shows no spinner", () => {
    render(
      <Button loading spinIcon>
        <Plus data-testid="icon" />
        Refresh
      </Button>,
    );
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("data-spin-icon", "true");
    expect(button.className).toContain("aria-busy:data-spin-icon:[&>svg]:animate-spin");
    expect(button.querySelector("[data-slot=button-spinner]")).toBeNull();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  it("keeps its color: the disabled grey applies only when not busy", () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole("button");
    expect(button.className).toContain("bg-primary");
    expect(button.className).toContain("disabled:not-aria-busy:bg-disabled");
  });

  it("is a plain button when not loading", () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-busy");
    expect(button.querySelector("[data-slot=button-spinner]")).toBeNull();
  });

  it("stays disabled when asked, loading or not", () => {
    render(<Button disabled>Save</Button>);
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("works as a link with asChild", () => {
    render(
      <Button asChild loading>
        <a href="/x">Open</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Open" });
    expect(link).toHaveAttribute("aria-busy", "true");
    expect(link.querySelector("[data-slot=button-spinner]")).not.toBeNull();
  });

  it(`keeps the spinner for at least ${MIN_BUSY_MS} ms when the work ends sooner`, () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(<Button loading>Refresh</Button>);
      rerender(<Button loading={false}>Refresh</Button>);
      const button = screen.getByRole("button", { name: "Refresh" });
      expect(button).toHaveAttribute("aria-busy", "true");
      act(() => vi.advanceTimersByTime(MIN_BUSY_MS - 1));
      expect(button).toHaveAttribute("aria-busy", "true");
      act(() => vi.advanceTimersByTime(1));
      expect(button).not.toHaveAttribute("aria-busy");
      expect(button).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ends at once when the work outlasts the minimum", () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(<Button loading>Save</Button>);
      act(() => vi.advanceTimersByTime(MIN_BUSY_MS * 3));
      expect(screen.getByRole("button")).toHaveAttribute("aria-busy", "true");
      rerender(<Button loading={false}>Save</Button>);
      expect(screen.getByRole("button")).not.toHaveAttribute("aria-busy");
    } finally {
      vi.useRealTimers();
    }
  });

  it("restarts the minimum when loading starts again inside an earlier hold", () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(<Button loading>Refresh</Button>);
      rerender(<Button loading={false}>Refresh</Button>);
      act(() => vi.advanceTimersByTime(400));
      // A second start, 100 ms before the first hold would end.
      rerender(<Button loading>Refresh</Button>);
      rerender(<Button loading={false}>Refresh</Button>);
      act(() => vi.advanceTimersByTime(MIN_BUSY_MS - 1));
      expect(screen.getByRole("button")).toHaveAttribute("aria-busy", "true");
      act(() => vi.advanceTimersByTime(1));
      expect(screen.getByRole("button")).not.toHaveAttribute("aria-busy");
    } finally {
      vi.useRealTimers();
    }
  });
});
