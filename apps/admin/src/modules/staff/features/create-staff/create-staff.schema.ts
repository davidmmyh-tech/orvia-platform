/**
 * The new staff account form's rules (staff-login.md). An empty password is left out, so the API
 * generates one. Pure.
 */
import { z } from "zod";
import { displayName, optionalNewPassword, username } from "@/lib/form/fields";
import { STAFF_ROLES } from "../../shared/staff-roles";

export const createStaffSchema = z.object({
  displayName,
  username,
  role: z.enum(STAFF_ROLES),
  /** Empty: the API generates one, shown once. */
  password: optionalNewPassword,
});

export type CreateStaffValues = z.infer<typeof createStaffSchema>;

export const emptyCreateStaff: CreateStaffValues = {
  displayName: "",
  username: "",
  role: STAFF_ROLES[0],
  password: "",
};

/** The API body: an empty password is left out, so the API generates one. */
export function toCreateStaffRequest({ password, ...rest }: CreateStaffValues) {
  return { ...rest, password: password || undefined };
}
