/**
 * The refusals of the accounts module, each with its `errorCode`. One place, so the same refusal
 * always answers the same way.
 */
import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";

export const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Not found");

/** The owner cannot leave, be removed or change role: ownership never moves. */
export const ownerCannotLeave = () => new AppException(ErrorCode.owner_cannot_leave, HttpStatus.CONFLICT, "The owner stays");

/** The caller's role is not enough for this member (an admin acting on the owner or another admin). */
export const forbidden = (message: string) => new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, message);

/** An account keeps at least one workspace: deleting everything is deleting the account. */
export const lastWorkspace = () => new AppException(ErrorCode.last_workspace, HttpStatus.CONFLICT, "Last workspace");

/** The account is scheduled for deletion: nobody works in it until the owner cancels. */
export const accountPendingDeletion = () => new AppException(ErrorCode.account_pending_deletion, HttpStatus.FORBIDDEN, "Account scheduled for deletion");

/** Staff suspended the account: nobody works in it until they lift it. `auth_me` gives the reason. */
export const accountSuspended = () => new AppException(ErrorCode.account_suspended, HttpStatus.FORBIDDEN, "Account suspended");

/** The workspace is locked: beyond what the plan and its paid slots cover. Read-only until a place covers it again. */
export const workspaceLocked = () => new AppException(ErrorCode.workspace_locked, HttpStatus.FORBIDDEN, "The workspace is locked");

/** A workspace id that is not one of the account's. */
export const unknownWorkspaces = () =>
  new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Unknown workspace", [{ field: "workspaceIds", rule: "workspaceOfAccount" }]);
