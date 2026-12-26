import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { type Me, meQuery } from "@/lib/session";
import { updateMe } from "../../shared/settings.service";
import { profileSchema, type ProfileValues } from "./profile.schema";

/** Name, mobile and language. Saving switches the language at once. No markup. */
export function useProfile(me: Me) {
  const { setLocale } = useT();
  const form = useAppForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: me.user.name, phone: me.user.phone ?? "", locale: me.user.locale },
  });

  const save = useMutation({
    mutationFn: (values: ProfileValues) => updateMe(values),
    onSuccess: (profile) => {
      queryClient.setQueryData(meQuery.queryKey, (old) =>
        old ? { ...old, user: { ...old.user, ...profile } } : old,
      );
      setLocale(profile.locale);
      form.reset({ name: profile.name, phone: profile.phone ?? "", locale: profile.locale });
    },
    onError: (error) => form.setServerErrors(error),
  });

  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    saved: save.isSuccess && !form.formState.isDirty,
  };
}
