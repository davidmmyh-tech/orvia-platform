import { optimisticUpdate } from "@orvistra/api-client/query";
import type { Locale } from "@orvistra/i18n";
import { useMutation } from "@tanstack/react-query";
import { type Me, meQuery } from "./session";
import { updateMe } from "./session.service";

/** The session with the user's language changed, as it will be once saved. Pure. */
export function applyLocale(me: Me | null, locale: Locale): Me | null {
  return me ? { ...me, user: { ...me.user, locale } } : me;
}

/**
 * The user menu's language choice, saved on the profile. Optimistic: the page switches at once
 * (the shell follows the profile's language) and goes back if the API refuses.
 */
export function useLanguage() {
  const change = useMutation({
    mutationFn: (locale: Locale) => updateMe({ locale }),
    ...optimisticUpdate<Me | null, Locale>({ queryKey: meQuery.queryKey, apply: applyLocale }),
  });
  return { setLanguage: (locale: Locale) => change.mutate(locale), error: change.error };
}
