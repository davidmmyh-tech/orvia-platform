import { z } from "zod";
import { email, pickedIds } from "@/lib/form/fields";

export const inviteSchema = z.object({ email, workspaceIds: pickedIds });

export type InviteValues = z.infer<typeof inviteSchema>;
