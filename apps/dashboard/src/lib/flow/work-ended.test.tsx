import { useQuery } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithApp } from "@/test/render";
import { waitingKey } from "../review/waiting-key";
import { meQuery } from "../session";
import { useWorkEnded } from "./work-ended";

const readMe = vi.fn(async () => null);
const readWaiting = vi.fn(async () => 1);
const reads = () => [readMe.mock.calls.length, readWaiting.mock.calls.length];

/** A page that shows the credits left and what waits, and follows one run. */
function Page({ also }: { also: () => void }) {
  const [going, setGoing] = useState(true);
  const [, redraw] = useState(0);
  useWorkEnded("w1", going, also);
  const credits = useQuery({ ...meQuery, queryFn: readMe });
  const waiting = useQuery({ queryKey: waitingKey("w1"), queryFn: readWaiting });
  return (
    <>
      <p>{credits.isSuccess && waiting.isSuccess ? "read" : "reading"}</p>
      <button onClick={() => redraw((n) => n + 1)}>draw again</button>
      <button onClick={() => setGoing(false)}>end</button>
    </>
  );
}

/** ai-and-chat.md, Cost: the credits left are right wherever they show. */
describe("useWorkEnded", () => {
  it("as a run ends, and only then, what waits and the credits left are read again, once", async () => {
    const also = vi.fn();
    renderWithApp(<Page also={also} />);
    await screen.findByText("read");
    fireEvent.click(screen.getByText("draw again"));
    expect(also).not.toHaveBeenCalled();
    expect(reads()).toEqual([1, 1]);
    fireEvent.click(screen.getByText("end"));
    await waitFor(() => expect(reads()).toEqual([2, 2]));
    fireEvent.click(screen.getByText("draw again"));
    expect(also).toHaveBeenCalledOnce();
    expect(reads()).toEqual([2, 2]);
  });
});
