import { useState } from "react";
import type { Waiting } from "../../shared/use-waiting";
import { keepOpened, type WaitingRow, waitingRows } from "./waiting-rules";

/** The list while it is open: its rows, which one is open, and those opened here kept once they are answered. */
export function useWaitingRows(waiting: Waiting) {
  const [open, setOpen] = useState("");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [rows, setRows] = useState<WaitingRow[]>([]);
  const [read, setRead] = useState<Waiting["data"]>(undefined);
  if (waiting.data !== read) {
    setRead(waiting.data);
    setRows(keepOpened(rows, waitingRows(waiting.data ?? []), opened));
  }
  return {
    rows,
    open,
    toggle: (key: string) => {
      setOpen(key);
      if (key) setOpened((now) => new Set(now).add(key));
    },
  };
}
