/** The invite form's rules: an email and the workspaces it opens. Mirrors the API's invite body. */
import { z } from "zod";
import { email, pickedIds } from "@/lib/form/fields";

export const inviteSchema = z.object({ email, workspaceIds: pickedIds });

export type InviteValues = z.infer<typeof inviteSchema>;
