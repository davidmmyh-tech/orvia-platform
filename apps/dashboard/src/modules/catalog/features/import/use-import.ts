import { ApiError } from "@orvistra/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { queryClient } from "@/lib/api";
import { catalogKey, catalogQuery, specsQuery } from "../../shared/catalog-queries";
import { checkImport, type ImportCheck, type ImportProblem, importProducts, type LocalText } from "../../shared/catalog.service";
import { bodyOf, type FieldId, groupsFor, hasTitle, type Matches, NO_MATCH, suggest, withColumn } from "./import-fields";
import { readFile, type Sheet } from "./read-table";

/** An import from the file to the last product: reading it, matching its columns, the check, then the batches. No markup. */

export type Step = "file" | "match" | "check" | "run";
export interface Run {
  state: "running" | "stopping" | "stopped" | "failed" | "done";
  /** The next batch to send. */
  next: number;
  added: number;
  leftOut: number;
  problems: ImportProblem[];
  /** The first product of the batch being added, and how many more are with it. */
  now: { first: LocalText; more: number } | null;
  secondsLeft: number | null;
  error: unknown;
}
const START: Run = { state: "running", next: 0, added: 0, leftOut: 0, problems: [], now: null, secondsLeft: null, error: null };

/** Between tries of a batch that did not get through; after them the person is asked. */
const WAITS_MS = [1000, 4000];
/** Too early to say how long is left before this many batches. */
const TIMED_AFTER = 2;

const mayPass = (error: unknown): boolean => !(error instanceof ApiError) || error.status >= 500 || error.status === 429;
/** The seconds since it was started, each time it is asked. */
const startTimer = () => {
  const began = performance.now();
  return () => (performance.now() - began) / 1000;
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useImport(workspaceId: string) {
  const catalog = useQuery(catalogQuery(workspaceId));
  const specs = useQuery({ ...specsQuery(workspaceId), enabled: catalog.isSuccess });
  const languages = catalog.data?.languages;
  const groups = useMemo(() => groupsFor(languages ?? [], specs.data ?? []), [languages, specs.data]);

  const [step, setStep] = useState<Step>("file");
  const [files, setFiles] = useState<File[]>([]);
  const [sheetAt, setSheetAt] = useState(0);
  const [matches, setMatches] = useState<Matches>({});
  const [publish, setPublish] = useState(false);
  const [run, setRun] = useState<Run | null>(null);

  const startWith = (sheet: Sheet) => setMatches(suggest(sheet.columns, languages ?? [], specs.data ?? []));
  const read = useMutation({
    mutationFn: readFile,
    onSuccess: (sheets) => {
      setSheetAt(0);
      startWith(sheets[0]!);
      setStep("match");
    },
  });
  const sheet = read.data?.[sheetAt];
  const body = () => bodyOf(sheet!, matches, new Set(groups.flatMap((group) => group.fields)));
  const check = useMutation({
    mutationFn: () => checkImport(workspaceId, body()),
    onSuccess: () => {
      setPublish(false);
      setStep("check");
    },
  });

  /** Asked to stop, or the page left: the batch on its way is let finish and no other is sent. */
  const halted = useRef(false);
  useEffect(() => {
    halted.current = false;
    return () => {
      halted.current = true;
    };
  }, []);

  async function send(plan: ImportCheck, from: Run) {
    halted.current = false;
    const { fields, rows } = body();
    const byLine = new Map(rows.map((row) => [row.line, row]));
    const productsFrom = (at: number) => plan.batches.slice(at).reduce((total, batch) => total + batch.products, 0);
    const elapsed = startTimer();
    let state: Run = { ...from, state: "running", error: null, secondsLeft: null };
    const show = (change: Partial<Run>) => {
      state = { ...state, ...change };
      // A stop asked for meanwhile stays said until it happens.
      setRun((shown) => (state.state === "running" && shown?.state === "stopping" ? { ...state, state: "stopping" } : state));
    };
    setRun(state);

    for (let at = from.next; at < plan.batches.length && !halted.current; at += 1) {
      const batch = plan.batches[at]!;
      show({ now: { first: batch.first, more: batch.products - 1 } });
      try {
        const answer = await persist(() => importProducts(workspaceId, { fields, rows: batch.lines.flatMap((line) => byLine.get(line) ?? []), publish }));
        const left = productsFrom(at + 1);
        const perProduct = elapsed() / (productsFrom(from.next) - left);
        show({
          next: at + 1,
          // The check named only products the store did not have: one that is there was added by a try whose answer was lost.
          added: state.added + answer.added + answer.already,
          leftOut: state.leftOut + answer.leftOut,
          problems: [...state.problems, ...answer.problems],
          secondsLeft: at + 1 - from.next < TIMED_AFTER ? null : perProduct * left,
        });
      } catch (error) {
        show({ state: "failed", error, now: null });
        break;
      }
    }
    if (state.state === "running") show({ state: state.next >= plan.batches.length ? "done" : "stopped", now: null });
    void queryClient.invalidateQueries({ queryKey: catalogKey(workspaceId) });
  }

  /** A batch may be sent again: the API adds nothing twice. */
  async function persist<T>(call: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await call();
      } catch (error) {
        const pause = WAITS_MS[attempt];
        if (!mayPass(error) || pause === undefined || halted.current) throw error;
        await wait(pause);
      }
    }
  }

  const busy = run?.state === "running" || run?.state === "stopping";
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  return {
    catalog,
    specs,
    groups,
    step,
    files,
    choose: (chosen: File[]) => {
      setFiles(chosen);
      read.reset();
      if (chosen[0]) read.mutate(chosen[0]);
    },
    read,
    sheets: read.data ?? [],
    sheet,
    sheetAt,
    setSheet: (at: number) => {
      setSheetAt(at);
      startWith(read.data![at]!);
      check.reset();
    },
    matchOf: (field: FieldId) => matches[field] ?? NO_MATCH,
    setColumn: (field: FieldId, column: number | null) => setMatches((now) => withColumn(now, field, column, sheet!.columns)),
    setFallback: (field: FieldId, fallback: string) => setMatches((now) => ({ ...now, [field]: { ...(now[field] ?? NO_MATCH), fallback } })),
    canCheck: hasTitle(matches),
    check,
    back: () => setStep(step === "check" ? "match" : "file"),
    publish,
    setPublish,
    run,
    start: () => {
      setStep("run");
      void send(check.data!, START);
    },
    stop: () => {
      halted.current = true;
      setRun((now) => now && { ...now, state: "stopping" });
    },
    goOn: () => void send(check.data!, run!),
    again: () => {
      setFiles([]);
      read.reset();
      check.reset();
      setRun(null);
      setStep("file");
    },
  };
}
export type Import = ReturnType<typeof useImport>;
