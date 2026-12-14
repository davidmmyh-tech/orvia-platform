import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderWithI18n } from "../../test/render";
import { ColorPicker } from "./color-picker";

function Picker({ initial = null }: { initial?: string | null }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <>
      <ColorPicker value={value} onChange={setValue} />
      <output>{value ?? "none"}</output>
      <button onClick={() => setValue("#00FF00")}>Typed green</button>
      <button onClick={() => setValue("navy")}>Typed nonsense</button>
    </>
  );
}

describe("ColorPicker", () => {
  it("shows the colour it is given, and says nothing until a colour is picked", () => {
    renderWithI18n(<Picker initial="#FF0000" />);
    expect(screen.getByRole("slider", { name: "Shade" })).toHaveAttribute("aria-valuetext", "Saturation 100%, brightness 100%");
    expect(screen.getByRole("slider", { name: "Hue" })).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByRole("status")).toHaveTextContent("#FF0000");
  });

  it("changes the shade with the arrow keys, in bigger steps with Shift", () => {
    renderWithI18n(<Picker initial="#FF0000" />);
    const shade = screen.getByRole("slider", { name: "Shade" });
    fireEvent.keyDown(shade, { key: "ArrowDown", shiftKey: true });
    expect(shade).toHaveAttribute("aria-valuetext", "Saturation 100%, brightness 90%");
    fireEvent.keyDown(shade, { key: "ArrowLeft" });
    expect(shade).toHaveAttribute("aria-valuetext", "Saturation 99%, brightness 90%");
    expect(screen.getByRole("status")).toHaveTextContent("#E60202");
    // The edge holds.
    fireEvent.keyDown(shade, { key: "ArrowUp", shiftKey: true });
    fireEvent.keyDown(shade, { key: "ArrowUp", shiftKey: true });
    expect(shade).toHaveAttribute("aria-valuetext", "Saturation 99%, brightness 100%");
  });

  it("changes the hue with its slider, and keeps the hue when the colour goes to black", () => {
    renderWithI18n(<Picker initial="#FF0000" />);
    const hue = screen.getByRole("slider", { name: "Hue" });
    hue.focus();
    fireEvent.keyDown(hue, { key: "ArrowRight" });
    expect(hue).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("status")).toHaveTextContent("#FF0400");

    const shade = screen.getByRole("slider", { name: "Shade" });
    for (let step = 0; step < 10; step++) fireEvent.keyDown(shade, { key: "ArrowDown", shiftKey: true });
    expect(screen.getByRole("status")).toHaveTextContent("#000000");
    expect(hue).toHaveAttribute("aria-valuenow", "1");
  });

  it("follows a colour typed beside it, and stays where it is for something that is not a colour", () => {
    renderWithI18n(<Picker />);
    expect(screen.getByRole("status")).toHaveTextContent("none");
    fireEvent.click(screen.getByRole("button", { name: "Typed green" }));
    expect(screen.getByRole("slider", { name: "Hue" })).toHaveAttribute("aria-valuenow", "120");
    fireEvent.click(screen.getByRole("button", { name: "Typed nonsense" }));
    expect(screen.getByRole("slider", { name: "Hue" })).toHaveAttribute("aria-valuenow", "120");
  });

  it("is the same in Arabic, with its names translated", () => {
    renderWithI18n(<Picker initial="#FF0000" />, "ar");
    expect(screen.getByRole("slider", { name: "تدرّج اللون" })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "درجة اللون" }).parentElement).toHaveAttribute("dir", "ltr");
  });
});
