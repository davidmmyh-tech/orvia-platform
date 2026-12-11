import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";
import { useAppForm } from "@/lib/form/use-app-form";
import { refreshStaffList } from "../../shared/staff-query";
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
    mutationFn: async (values: CreateStaffValues) =>
      unwrap(await api.POST("/v1/staff", { body: toCreateStaffRequest(values) })),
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
