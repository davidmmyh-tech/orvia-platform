import { z } from "zod";
import {
  anyText,
  displayName,
  newPassword,
  passwordMismatch,
  passwordsMatch,
  username,
} from "@/lib/form/fields";

/** First-time setup rules (docs/features/first-time-setup.md). The setup token is asked for on servers only. */
export function setupSchema({ tokenRequired }: { tokenRequired: boolean }) {
  return z
    .object({
      setupToken: tokenRequired ? anyText : z.string(),
      displayName,
      username,
      password: newPassword,
      confirm: z.string(),
    })
    .refine(passwordsMatch, passwordMismatch);
}

export type SetupValues = z.infer<ReturnType<typeof setupSchema>>;

export const emptySetup: SetupValues = {
  setupToken: "",
  displayName: "",
  username: "",
  password: "",
  confirm: "",
};

/** The API body: no confirm field, and the token only when the server needs one. */
export function toSetupRequest(values: SetupValues, { tokenRequired }: { tokenRequired: boolean }) {
  const { username, displayName, password, setupToken } = values;
  return { username, displayName, password, ...(tokenRequired ? { setupToken } : {}) };
}
