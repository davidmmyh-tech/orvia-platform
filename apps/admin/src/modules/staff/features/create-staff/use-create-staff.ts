import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useAppForm } from "@orvistra/api-client/form";
import { refreshStaffList } from "../../shared/staff-query";
import { createStaff } from "../../shared/staff.service";
import {
  createStaffSchema,
  type CreateStaffValues,
  emptyCreateStaff,
  toCreateStaffRequest,
} from "./create-staff.schema";

/** Creating a staff account: the form, the API call, and the list refresh. No markup. */
export function useCreateStaff() {
  const form = useAppForm<CreateStaffValues>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: emptyCreateStaff,
  });

  const create = useMutation({
    mutationFn: (values: CreateStaffValues) => createStaff(toCreateStaffRequest(values)),
    onSuccess: () => refreshStaffList(),
    onError: (error) => form.setServerErrors(error, { fields: { username_taken: "username" } }),
  });

  return {
    form,
    submit: form.handleSubmit((values) => create.mutate(values)),
    pending: create.isPending,
    /** The new account and its generated password (shown once), after success. */
    created: create.data,
    /** Back to an empty form, for the next time the dialog opens. */
    reset: () => {
      form.reset(emptyCreateStaff);
      create.reset();
    },
  };
}
