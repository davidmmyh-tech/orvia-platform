import { z } from "zod";

/** The word staff type before an account is deleted at once: there is no way back. */
export const DELETE_WORD = "delete";

export const deleteAccountSchema = z.object({
  confirm: z.string().refine((value) => value.trim().toLowerCase() === DELETE_WORD, { message: `Type ${DELETE_WORD} to confirm.` }),
});

export type DeleteAccountValues = z.infer<typeof deleteAccountSchema>;

export const emptyDeleteAccount: DeleteAccountValues = { confirm: "" };
