/** Who may call a staff route (staff-login.md, Roles), and the signed-in staff member as a parameter. */
import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Request } from "express";
import { StaffRole } from "@/generated/prisma/enums";
import type { AuthenticatedStaff } from "./authenticated-staff";

export const STAFF_ROLES = "orvistra:staff-roles";

/**
 * The roles a route with no `@StaffOnly` allows (decided 2026-12-22): the admin and editors, as
 * before support staff existed. Support staff reach only what names them, so a new route is never
 * opened to them by being left unmarked.
 */
export const UNMARKED_ROLES: readonly StaffRole[] = ["admin", "editor"];

/** Limits a route to some staff roles. Without it, the route allows `UNMARKED_ROLES`. */
export const StaffOnly = (...roles: StaffRole[]) => SetMetadata(STAFF_ROLES, roles);

/** Any signed-in staff member, whatever their role: who they are, signing out, the live connection. */
export const AnyStaff = () => SetMetadata(STAFF_ROLES, Object.values(StaffRole));

/** The signed-in staff member. Only on routes that are not @Public(). */
export const CurrentStaff = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedStaff => {
  const staff = context.switchToHttp().getRequest<Request>().staff;
  if (!staff) throw new Error("CurrentStaff used on a route without a signed-in staff member");
  return staff;
});
