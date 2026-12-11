import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Request } from "express";
import type { StaffRole } from "../../../../generated/prisma/enums";
import type { AuthenticatedStaff } from "./authenticated-staff";

export const STAFF_ROLES = "orvia:staff-roles";

/** Limits a route to some staff roles. Without it, any signed-in staff member may call the route. */
export const StaffOnly = (...roles: StaffRole[]) => SetMetadata(STAFF_ROLES, roles);

/** The signed-in staff member. Only on routes that are not @Public(). */
export const CurrentStaff = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedStaff => {
  const staff = context.switchToHttp().getRequest<Request>().staff;
  if (!staff) throw new Error("CurrentStaff used on a route without a signed-in staff member");
  return staff;
});
