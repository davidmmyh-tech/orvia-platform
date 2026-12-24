import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RichText } from "./rich-text";

describe("RichText", () => {
  it("shows a workspace's picture where the writing points at one by its file id", () => {
    render(<RichText picture={(fileId, alt) => <span role="img" aria-label={`${alt} (${fileId})`} />}>{"This one:\n\n![A red can](file:f1)"}</RichText>);
    expect(screen.getByRole("img", { name: "A red can (f1)" })).toBeInTheDocument();
  });

  it("never loads a picture from elsewhere, and leaves a file's picture out where none can be drawn", () => {
    const { container } = render(<RichText>{"![x](https://example.test/a.png) and ![y](file:f1)"}</RichText>);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
