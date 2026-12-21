import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { CountryPicker } from "./country-picker";
import { renderWithI18n } from "../../test/render";

function Picker({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="country">Country</label>
      <CountryPicker id="country" value={value} onChange={setValue} />
      <output>{value}</output>
    </>
  );
}

describe("CountryPicker", () => {
  afterEach(() => window.localStorage.clear());

  it("finds a country by part of its name and picks it with Enter", () => {
    renderWithI18n(<Picker />);
    expect(screen.getByLabelText("Country")).toHaveTextContent("Choose a country");
    fireEvent.click(screen.getByLabelText("Country"));
    const search = screen.getByLabelText("Search countries");
    fireEvent.change(search, { target: { value: "egy" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(search, { key: "Enter" });
    expect(screen.getByText("EG", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByLabelText("Country")).toHaveTextContent("Egypt");
  });

  it("moves with the arrow keys and picks with a click", () => {
    renderWithI18n(<Picker />);
    fireEvent.click(screen.getByLabelText("Country"));
    const search = screen.getByLabelText("Search countries");
    fireEvent.change(search, { target: { value: "united" } });
    fireEvent.keyDown(search, { key: "ArrowDown" });
    const second = screen.getAllByRole("option")[1]!;
    expect(search).toHaveAttribute("aria-activedescendant", second.id);
    fireEvent.click(screen.getByRole("option", { name: "United States" }));
    expect(screen.getByText("US", { selector: "output" })).toBeInTheDocument();
  });

  it("says when nothing matches", () => {
    renderWithI18n(<Picker />);
    fireEvent.click(screen.getByLabelText("Country"));
    fireEvent.change(screen.getByLabelText("Search countries"), { target: { value: "zzz" } });
    expect(screen.getByText("No country matches that.")).toBeInTheDocument();
  });

  it("names and searches countries in Arabic", () => {
    renderWithI18n(<Picker initial="EG" />, "ar");
    expect(screen.getByLabelText("Country")).toHaveTextContent("مصر");
    fireEvent.click(screen.getByLabelText("Country"));
    fireEvent.change(screen.getByLabelText("دوّر على دولة"), { target: { value: "السعودية" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toContain("المملكة العربية السعودية");
  });
});
