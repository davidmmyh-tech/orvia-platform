import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "../../test/render";
import { AttachPicture } from "./attach-picture";

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

function Harness() {
  const [picture, setPicture] = useState<File | null>(null);
  return <AttachPicture id="attach" value={picture} onChange={setPicture} accept={["image/png", "image/jpeg"]} maxSize={1024} />;
}

const choose = (picked: File) => fireEvent.change(document.querySelector("#attach input[type=file]")!, { target: { files: [picked] } });

describe("AttachPicture", () => {
  it("takes one picture from its chooser, shows it, and removes it", () => {
    URL.createObjectURL = vi.fn(() => "blob:picture");
    URL.revokeObjectURL = vi.fn();
    renderWithI18n(<Harness />);
    expect(screen.getByRole("button", { name: "Add a picture" })).toBeInTheDocument();
    choose(file("damage.png", "image/png"));
    expect(screen.getByText("damage.png")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove damage.png" }));
    expect(screen.queryByText("damage.png")).not.toBeInTheDocument();
  });

  it("says why it refuses a file", () => {
    renderWithI18n(<Harness />);
    choose(file("notes.pdf", "application/pdf"));
    expect(screen.getByRole("alert")).toHaveTextContent("notes.pdf isn't a supported file type.");
    choose(file("huge.png", "image/png", 4096));
    expect(screen.getByRole("alert")).toHaveTextContent("huge.png is larger than");
  });
});
