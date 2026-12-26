import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { PlanCustomizer, PlanDeal, PlanItems, PlanPayments } from "./plan-customizer";
import { StepsBar } from "./steps-bar";

const EN = { credits: "Extra monthly credits", price: "EGP 99 a month for each 500", chosen: "credits a month", less: "Less", more: "More", summary: "Your plan", total: "To pay", pay: "Pay", today: "Today", nothing: "Nothing to pay today", deal: "Growth gives you at least the same for less", take: "Choose Growth" };
const AR: typeof EN = { credits: "رصيد زيادة كل شهر", price: "99 جنيه في الشهر لكل 500", chosen: "رصيد كل شهر", less: "أقل", more: "أكتر", summary: "باقتك", total: "هتدفع", pay: "ادفع", today: "النهارده", nothing: "مش هتدفع حاجة النهارده", deal: "باقة النمو بتديك نفس الحاجة أو أكتر بسعر أقل", take: "اختار النمو" };

function Example({ words, onTake }: { words: typeof EN; onTake: () => void }) {
  const [credits, setCredits] = useState(0);
  return (
    <PlanCustomizer
      summaryTitle={words.summary}
      summary={
        <>
          <PlanPayments
            payments={[
              { id: "today", title: words.today, lines: [], total: { label: words.total, amount: "0" }, empty: words.nothing },
              { id: "next", title: words.pay, lines: [{ id: "plan", label: words.summary, amount: "349" }], total: { label: words.total, amount: "349" } },
            ]}
          />
          <PlanDeal title={words.deal} gains={[{ id: "users", text: "5 > 3" }]} action={<button onClick={onTake}>{words.take}</button>} />
        </>
      }
      total={{ label: words.total, amount: "349" }}
      action={<button>{words.pay}</button>}
    >
      <PlanItems
        items={[{ id: "credits", label: words.credits, price: words.price, chosen: credits ? `+${credits} ${words.chosen}` : null, value: credits, onChange: setCredits, max: 1_500, step: 500 }]}
        less={words.less}
        more={words.more}
      />
    </PlanCustomizer>
  );
}

describe("PlanCustomizer", () => {
  it.each([EN, AR])("counts credits as credits, and says what is chosen only once something is ($summary)", (words) => {
    render(<Example words={words} onTake={vi.fn()} />);
    const number = screen.getByRole("spinbutton", { name: words.credits });
    expect(number).toHaveAccessibleDescription(words.price);
    fireEvent.click(screen.getByRole("button", { name: words.more }));
    expect(number).toHaveValue("500");
    expect(number).toHaveAccessibleDescription(`${words.price} +500 ${words.chosen}`);
    fireEvent.keyDown(number, { key: "ArrowUp" });
    expect(number).toHaveValue("1,000");
  });

  it("reads a typed amount when it is finished, to the nearest step and never past the most", () => {
    render(<Example words={EN} onTake={vi.fn()} />);
    const number = screen.getByRole("spinbutton");
    fireEvent.change(number, { target: { value: "9" } });
    fireEvent.change(number, { target: { value: "990" } });
    expect(number).toHaveValue("990");
    fireEvent.blur(number);
    expect(number).toHaveValue("1,000");
    fireEvent.change(number, { target: { value: "90000" } });
    fireEvent.keyDown(number, { key: "Enter" });
    expect(number).toHaveValue("1,500");
  });

  it("keeps each payment apart, says when nothing is paid, and leads to the better package", () => {
    const onTake = vi.fn();
    render(<Example words={EN} onTake={onTake} />);
    expect(within(screen.getByRole("region", { name: "Today" })).getByText("Nothing to pay today")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Pay" })).getAllByText("349")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Choose Growth" }));
    expect(onTake).toHaveBeenCalled();
  });
});

describe("StepsBar", () => {
  it.each([
    ["Subscribing", ["Plan", "Account", "Pay"], "done"],
    ["الاشتراك", ["الباقة", "الحساب", "الدفع"], "خلصت"],
  ])("says which step this is and which are done (%s)", (label, steps, done) => {
    render(<StepsBar label={label} steps={steps} current={1} done={done} />);
    const items = within(screen.getByRole("list", { name: label })).getAllByRole("listitem");
    expect(items.map((item) => item.getAttribute("aria-current"))).toEqual([null, "step", null]);
    expect(items[0]).toHaveTextContent(done);
    expect(items[2]).not.toHaveTextContent(done);
  });
});
