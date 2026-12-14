import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import type { AuthenticatedUser } from "./authenticated-user";

/** The signed-in customer. Only on customer routes that are not @Public(). */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedUser => {
  const user = context.switchToHttp().getRequest<Request>().customer;
  if (!user) throw new Error("CurrentUser used on a route without a signed-in customer");
  return user;
});
