import type { ReactNode } from "react";
import { sharedMessages, type SharedKey } from "../catalogs";
import { mergeMessages, type KeysOf, type Messages } from "../messages";
import { MessagesProvider, useI18n, type I18nValue } from "./provider";

/**
 * Everything an app needs, in one call. Pass the app's catalogs (one per module);
 * common words and API error text are added for you.
 *
 *   export const { I18nProvider, useT } = createI18n(navMessages, staffMessages);
 */
export function createI18n<const Catalogs extends readonly Messages<string>[]>(
  ...catalogs: Catalogs
) {
  type Key = KeysOf<Catalogs[number]> | SharedKey;
  const messages = mergeMessages(sharedMessages, ...catalogs) as Messages<Key>;

  function I18nProvider({ children }: { children: ReactNode }) {
    return <MessagesProvider messages={messages}>{children}</MessagesProvider>;
  }

  /** `const { t, locale, dir, setLocale } = useT()` */
  const useT = (): I18nValue<Key> => useI18n<Key>();

  return { I18nProvider, useT, messages };
}
