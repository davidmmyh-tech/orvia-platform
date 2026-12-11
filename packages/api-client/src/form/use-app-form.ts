import { useCallback, useEffect, useRef, useState } from "react";
import {
  type DefaultValues,
  type FieldValues,
  type Path,
  useForm,
  type UseFormHandleSubmit,
  type UseFormProps,
  type UseFormReturn,
} from "react-hook-form";
import { draftSnapshot, readFormDraft, removeFormDraft, writeFormDraft } from "./form-drafts";
import { placeServerError, type ServerErrorOptions } from "./server-errors";

/** Wait after the last keystroke before writing a draft, so typing does not write on every key. */
const DRAFT_SAVE_DELAY_MS = 200;

export type AppFormProps<T extends FieldValues> = UseFormProps<T> & {
  /**
   * Opt-in: keeps what was typed in localStorage under this key, so a refresh, a close or a cancel
   * does not lose it. Only a successful save clears it. Leave it out on forms with passwords or
   * tokens (sign-in, setup, staff accounts); sensitive-looking fields are never stored anyway.
   * For create forms: an edit form starts from the saved record, not from a draft.
   */
  draftKey?: string;
};

export type AppFormReturn<T extends FieldValues> = UseFormReturn<T> & {
  /** Shows a failed request in the form: under its field when it belongs to one, else on the root line. */
  setServerErrors: (error: unknown, options?: ServerErrorOptions) => void;
};

/**
 * `useForm` for every form in the dashboard and admin.
 * - `keepFieldsRef` on every `reset()`: without it, a reset with no re-render after it (a dialog closing)
 *   unhooks the registered inputs, and later typing never reaches the form values.
 * - `setServerErrors`: API errors under their fields (see placeServerError).
 * - `draftKey` (opt-in): drafts that survive a refresh (see form-drafts.ts).
 */
export function useAppForm<T extends FieldValues>({ draftKey, ...props }: AppFormProps<T>): AppFormReturn<T> {
  const { defaultValues } = props;
  const [draft] = useState(() => (draftKey ? readFormDraft(draftKey) : undefined));
  const baseline = useRef(typeof defaultValues === "function" ? undefined : defaultValues);

  const form = useForm<T>({
    ...props,
    defaultValues:
      draft && typeof defaultValues !== "function" ? ({ ...defaultValues, ...draft } as DefaultValues<T>) : defaultValues,
    resetOptions: { keepFieldsRef: true, ...props.resetOptions },
  });
  const { getValues, setError, subscribe, handleSubmit: submitHandler } = form;

  // Set when a submit passes validation; a failed request (setServerErrors) or a later edit clears it.
  const submitted = useRef(false);

  useEffect(() => {
    if (!draftKey) return;
    const initial = draftSnapshot((baseline.current ?? {}) as Record<string, unknown>);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      timer = undefined;
      const values = getValues() as Record<string, unknown>;
      if (draftSnapshot(values) === initial) removeFormDraft(draftKey);
      else writeFormDraft(draftKey, values);
    };
    const flush = () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      save();
    };
    // Stores a restored draft again (StrictMode's second mount runs the cleanup below first).
    save();
    const unsubscribe = subscribe({
      formState: { values: true },
      callback: () => {
        submitted.current = false;
        clearTimeout(timer);
        timer = setTimeout(save, DRAFT_SAVE_DELAY_MS);
      },
    });
    // A refresh does not unmount, so the last keystrokes are written here.
    window.addEventListener("pagehide", flush);
    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", flush);
      // Saved: the draft is done. Closed or cancelled: keep the last keystrokes.
      if (submitted.current) {
        clearTimeout(timer);
        removeFormDraft(draftKey);
      } else {
        flush();
      }
    };
  }, [draftKey, getValues, subscribe]);

  const handleSubmit = useCallback<UseFormHandleSubmit<T>>(
    (onValid, onInvalid) =>
      submitHandler((data, event) => {
        submitted.current = true;
        return onValid(data, event);
      }, onInvalid),
    [submitHandler],
  );

  const setServerErrors = useCallback(
    (error: unknown, options?: ServerErrorOptions) => {
      submitted.current = false;
      for (const { name, message } of placeServerError(error, Object.keys(getValues()), options)) {
        setError(name as Path<T> | "root", { type: "server", message });
      }
    },
    [getValues, setError],
  );

  return { ...form, handleSubmit, setServerErrors };
}
