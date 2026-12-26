import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Stepper } from "./stepper";

const EN = { label: "Extra workspaces", less: "One less", more: "One more" };
const AR = { label: "مساحات عمل زيادة", less: "قلّل واحدة", more: "زوّد واحدة" };

type ExampleProps = { onChange: (value: number) => void; start?: number; max?: number; disabled?: boolean; words?: typeof EN };

function Example({ onChange, start = 0, max = 3, disabled, words = EN }: ExampleProps) {
  const [value, setValue] = useState(start);
  const change = (next: number) => {
    setValue(next);
    onChange(next);
  };
  return (
    <>
      <label htmlFor="n">{words.label}</label>
      <Stepper id="n" value={value} onChange={change} max={max} less={words.less} more={words.more} disabled={disabled} />
    </>
  );
}

describe("Stepper", () => {
  it.each([EN, AR])("goes up and down by one and stops at both ends ($label)", (words) => {
    const onChange = vi.fn();
    render(<Example onChange={onChange} max={2} words={words} />);
    const number = screen.getByRole("spinbutton", { name: words.label });
    const less = screen.getByRole("button", { name: words.less });
    const more = screen.getByRole("button", { name: words.more });
    expect(less).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(less);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(more);
    fireEvent.click(more);
    expect(number).toHaveValue("2");
    expect(number).toHaveAttribute("aria-valuenow", "2");
    // At the end it keeps its place for the keyboard, and does nothing.
    expect(more).toHaveAttribute("aria-disabled", "true");
    expect(more).toBeEnabled();
    fireEvent.click(more);
    expect(onChange).toHaveBeenCalledTimes(2);
    fireEvent.click(less);
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it("moves with the up and down keys, and takes a typed number inside its bounds", () => {
    const onChange = vi.fn();
    render(<Example onChange={onChange} max={50} />);
    const number = screen.getByRole("spinbutton");
    fireEvent.keyDown(number, { key: "ArrowUp" });
    expect(onChange).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(number, { key: "ArrowDown" });
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.change(number, { target: { value: "١٢" } });
    expect(onChange).toHaveBeenLastCalledWith(12);
    fireEvent.change(number, { target: { value: "999" } });
    expect(onChange).toHaveBeenLastCalledWith(50);
    fireEvent.change(number, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it("changes nothing while disabled", () => {
    const onChange = vi.fn();
    render(<Example onChange={onChange} start={1} disabled />);
    fireEvent.click(screen.getByRole("button", { name: "One more" }));
    fireEvent.keyDown(screen.getByRole("spinbutton"), { key: "ArrowUp" });
    expect(screen.getByRole("spinbutton")).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
