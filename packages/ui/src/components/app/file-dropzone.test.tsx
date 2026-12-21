import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderWithI18n } from "../../test/render";
import { FileDropzone } from "./file-dropzone";

const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type });

function Harness(props: { maxFiles?: number }) {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <FileDropzone
      id="files"
      value={files}
      onChange={setFiles}
      accept={["image/*"]}
      maxSize={1024}
      {...props}
    />
  );
}

const drop = (files: File[]) => {
  const zone = document.getElementById("files")!;
  fireEvent.dragEnter(zone, { dataTransfer: { files } });
  expect(zone).toHaveAttribute("data-dragging");
  fireEvent.drop(zone, { dataTransfer: { files } });
};

describe("FileDropzone", () => {
  it("takes dropped files and explains the ones it refuses", () => {
    renderWithI18n(<Harness />);
    drop([
      file("logo.png", "image/png"),
      file("notes.pdf", "application/pdf"),
      file("huge.png", "image/png", 4096),
    ]);

    expect(screen.getByText("logo.png")).toBeInTheDocument();
    expect(screen.queryByText("notes.pdf")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("notes.pdf isn't a supported file type.");
    expect(screen.getByRole("alert")).toHaveTextContent("huge.png is larger than 1 kB.");
  });

  it("removes a file, and hides the zone once a single-file field is full", () => {
    renderWithI18n(<Harness maxFiles={1} />);
    drop([file("logo.png", "image/png")]);
    expect(document.getElementById("files")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Remove logo.png" }));
    expect(screen.queryByText("logo.png")).not.toBeInTheDocument();
    expect(document.getElementById("files")).not.toBeNull();
  });

  it("speaks Arabic", () => {
    renderWithI18n(<Harness />, "ar");
    expect(screen.getByRole("button", { name: "اختارها من جهازك" })).toBeInTheDocument();
  });
});
