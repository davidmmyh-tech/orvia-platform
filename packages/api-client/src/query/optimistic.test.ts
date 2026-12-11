import { MutationObserver, QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";
import { optimisticUpdate } from "./optimistic";

type Item = { id: string; on: boolean };
type Toggle = { id: string; on: boolean };
const key = ["items"];

/** A call that settles when the test says so. */
function deferred() {
  let resolve!: () => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r));
let stop = () => {};
afterEach(() => stop());

/** A cached list watched as a mounted screen would watch it, and a toggle on it. `server` is what the API holds. */
async function setup(server: Item[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const observer = new QueryObserver<Item[]>(client, {
    queryKey: key,
    queryFn: () => structuredClone(server),
  });
  stop = observer.subscribe(() => {});
  client.setQueryData<Item[]>(key, [
    { id: "a", on: false },
    { id: "b", on: false },
  ]);
  const toggle = (call: Promise<void>, change: Toggle) =>
    new MutationObserver(client, {
      mutationFn: (_change: Toggle) => call,
      ...optimisticUpdate<Item[], Toggle>({
        queryKey: key,
        apply: (items, { id, on }) =>
          items.map((item) => (item.id === id ? { ...item, on } : item)),
      }),
    })
      .mutate(change)
      .catch(() => {});
  const shown = () => client.getQueryData<Item[]>(key)!.map((i) => i.on);
  const settled = async () => {
    await tick();
    await client.getQueryCache().find({ queryKey: key })!.promise;
  };
  return { toggle, shown, settled };
}

describe("optimisticUpdate", () => {
  it("shows the change at once, before the API answers", async () => {
    const t = await setup([
      { id: "a", on: true },
      { id: "b", on: false },
    ]);
    const call = deferred();
    const done = t.toggle(call.promise, { id: "a", on: true });
    await tick();
    expect(t.shown()).toEqual([true, false]);

    call.resolve();
    await done;
    await t.settled();
    expect(t.shown()).toEqual([true, false]);
  });

  it("puts the data back when the API refuses", async () => {
    const t = await setup([
      { id: "a", on: false },
      { id: "b", on: false },
    ]);
    const call = deferred();
    const done = t.toggle(call.promise, { id: "a", on: true });
    await tick();
    expect(t.shown()).toEqual([true, false]);

    call.reject(new Error("refused"));
    await done;
    expect(t.shown()).toEqual([false, false]);
  });

  it("keeps a change still on its way when another fails, then shows what the API has", async () => {
    const t = await setup([
      { id: "a", on: false },
      { id: "b", on: true },
    ]);
    const first = deferred();
    const second = deferred();
    const a = t.toggle(first.promise, { id: "a", on: true });
    const b = t.toggle(second.promise, { id: "b", on: true });
    await tick();

    first.reject(new Error("refused"));
    await a;
    expect(t.shown()).toEqual([true, true]); // b is still on its way: nothing is put back yet

    second.resolve();
    await b;
    await t.settled();
    expect(t.shown()).toEqual([false, true]); // the refetch after the last one shows the API's data
  });
});
