/** The free account page's data and its one form (billing/free-account.md). No markup. */
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { freeAccountQuery } from "../../shared/packages-queries";
import { updateFreeAccount } from "../../shared/packages.service";
import {
  type FreeAccountValues,
  freeAccountSchema,
  toFreeAccountRequest,
  toFreeAccountValues,
} from "./free-account.schema";

export const CONFLICT_TEXT =
  "Someone else saved this setting while you were editing. Their value is shown now; make your change again if it is still needed.";

/** The setting, the base storage and the numbers; the setting is a locked summary until Edit. */
export function useFreeAccount() {
  const state = useQuery(freeAccountQuery);
  const saved = state.data?.setting ?? null;
  const values = state.data ? toFreeAccountValues(saved) : undefined;
  const [open, setOpen] = useState(false);
  /** Another save came first: the value read again is shown, and the page says why. */
  const [conflict, setConflict] = useState(false);

  const form = useAppForm<FreeAccountValues>({ resolver: zodResolver(freeAccountSchema), values });
  const save = useMutation({
    mutationFn: (v: FreeAccountValues) => updateFreeAccount(toFreeAccountRequest(v, saved)),
    onSuccess: (next) => {
      queryClient.setQueryData(freeAccountQuery.queryKey, next);
      setOpen(false);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.errorCode === "conflict") {
        setConflict(true);
        void state.refetch();
        return;
      }
      form.setServerErrors(error);
    },
  });

  return {
    state,
    saved,
    open,
    form,
    pending: save.isPending,
    conflict,
    /** Shown after a save, until the section opens again. */
    justSaved: save.isSuccess && !open,
    edit: () => {
      setConflict(false);
      save.reset();
      if (values) form.reset(values);
      setOpen(true);
    },
    cancel: () => {
      if (values) form.reset(values);
      save.reset();
      setConflict(false);
      setOpen(false);
    },
    submit: form.handleSubmit((v) => {
      setConflict(false);
      save.mutate(v);
    }),
  };
}
