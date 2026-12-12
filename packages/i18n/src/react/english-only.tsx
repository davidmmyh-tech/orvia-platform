import type { ReactNode } from "react";
import { sharedMessages } from "../catalogs";
import { MessagesProvider } from "./provider";

/**
 * For an English-only app (the admin): the shared components (forms, pickers, layouts) read their
 * words and the API's error text in English, with no language switch. The app writes its own text
 * in English directly, with no catalog.
 */
export function EnglishOnlyProvider({ children }: { children: ReactNode }) {
  return (
    <MessagesProvider messages={sharedMessages} englishOnly>
      {children}
    </MessagesProvider>
  );
}
