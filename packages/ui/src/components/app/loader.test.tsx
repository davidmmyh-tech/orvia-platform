import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithI18n } from "../../test/render";
import { Loader, PageLoader } from "./loader";

describe("Loader", () => {
  it("says what is loading, as a status, with the mark drawn as decoration", () => {
    renderWithI18n(<Loader label="Loading the logs" />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading the logs");
    // The tile is decorative: the label is the one thing read out.
    expect(screen.queryByRole("img")).toBeNull();
    expect(status.querySelector("path")).toHaveClass("animate-ring-draw", "motion-reduce:animate-none");
    expect(status.querySelector("circle")).toHaveClass("animate-dot-pulse");
  });

  it("says Loading by default, and can keep the label for screen readers only", () => {
    renderWithI18n(<Loader showLabel={false} />);
    expect(screen.getByText("Loading…")).toHaveClass("sr-only");
  });

  it("fills the page's area for a first load", () => {
    renderWithI18n(<PageLoader />);
    expect(screen.getByRole("status")).toHaveClass("min-h-[50vh]");
  });
});
