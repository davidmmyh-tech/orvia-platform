import { useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import type { ContentValues } from "./edit-entry.schema";

type Session = {
  id: string;
  paths: string[];
  before: unknown[];
  /** For an item just added: Cancel takes it away again. */
  discard?: () => void;
};

/**
 * One piece of the entry open at a time (a section, or one item of a list); the rest show
 * as summaries. Opening keeps a copy of the piece: Cancel puts it back, Done checks the
 * piece and closes it when it is valid. Changes stay in the form until Save draft.
 * Opening another piece closes the open one and keeps its changes.
 */
export function usePieceEditor() {
  const { getValues, setValue, trigger, clearErrors } = useFormContext<ContentValues>();
  const [openId, setOpenId] = useState<string | null>(null);
  const session = useRef<Session | null>(null);

  const close = () => {
    session.current = null;
    setOpenId(null);
  };

  return {
    openId,
    isOpen: (id: string) => openId === id,
    open: (id: string, paths: string[], options: { discard?: () => void } = {}) => {
      session.current = { id, paths, before: paths.map((path) => structuredClone(getValues(path))), ...options };
      setOpenId(id);
    },
    done: async () => {
      const current = session.current;
      if (!current) return;
      if (await trigger(current.paths)) close();
    },
    cancel: () => {
      const current = session.current;
      if (!current) return;
      if (current.discard) current.discard();
      else {
        current.paths.forEach((path, index) => setValue(path, current.before[index], { shouldDirty: true }));
        clearErrors(current.paths);
      }
      close();
    },
  };
}

export type PieceEditor = ReturnType<typeof usePieceEditor>;
