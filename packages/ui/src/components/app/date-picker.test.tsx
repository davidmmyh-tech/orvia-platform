import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderWithI18n } from "../../test/render";
import { DatePicker } from "./date-picker";

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <DatePicker id="due" value={value} onChange={setValue} clearable />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("DatePicker", () => {
  it("shows the saved day in the reader's language and picks another from the calendar", () => {
    renderWithI18n(<Harness initial="2026-03-14" />);
    const trigger = document.getElementById("due")!;
    expect(trigger).toHaveTextContent("March 14, 2026");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: /March 20th, 2026/ }));
    expect(screen.getByTestId("value")).toHaveTextContent("2026-03-20");

    fireEvent.click(screen.getByRole("button", { name: "Clear date" }));
    expect(screen.getByTestId("value")).toBeEmptyDOMElement();
    expect(trigger).toHaveTextContent("Pick a date");
  });
});
